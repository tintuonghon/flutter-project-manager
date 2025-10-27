import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // API Keys Management
  apiKeys: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const { getUserApiKeys } = await import("./db");
      const { decrypt } = await import("./encryption");
      const keys = await getUserApiKeys(ctx.user.id);
      // Return keys with decrypted values
      return keys.map((key) => ({
        ...key,
        keyValue: decrypt(key.keyValue),
      }));
    }),
    create: protectedProcedure
      .input(
        z.object({
          keyName: z.string().min(1),
          keyValue: z.string().min(1),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { createApiKey, getApiKeyByName } = await import("./db");
        const { encrypt } = await import("./encryption");
        
        // Check if key already exists
        const existing = await getApiKeyByName(ctx.user.id, input.keyName);
        if (existing) {
          throw new Error("API key with this name already exists");
        }
        
        await createApiKey({
          userId: ctx.user.id,
          keyName: input.keyName,
          keyValue: encrypt(input.keyValue),
        });
        return { success: true };
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          keyValue: z.string().min(1),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { updateApiKey } = await import("./db");
        const { encrypt } = await import("./encryption");
        await updateApiKey(input.id, ctx.user.id, encrypt(input.keyValue));
        return { success: true };
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const { deleteApiKey } = await import("./db");
        await deleteApiKey(input.id, ctx.user.id);
        return { success: true };
      }),
  }),

  // Projects Management
  projects: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const { getUserProjects } = await import("./db");
      return getUserProjects(ctx.user.id);
    }),
    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ ctx, input }) => {
        const { getProjectById, getProjectScreenshots, getProjectAnalysis, getProjectSteps } = await import("./db");
        const project = await getProjectById(input.id, ctx.user.id);
        if (!project) throw new Error("Project not found");
        
        const screenshots = await getProjectScreenshots(input.id);
        const analysis = await getProjectAnalysis(input.id);
        const steps = await getProjectSteps(input.id);
        
        return { project, screenshots, analysis, steps };
      }),
    create: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1),
          appStoreLink: z.string().optional(),
          featureDescription: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { createProject, createProjectStep } = await import("./db");
        const projectId = await createProject({
          userId: ctx.user.id,
          ...input,
        });
        
        // Initialize workflow steps
        const steps = [
          { stepNumber: 1, stepName: "Input Form" },
          { stepNumber: 2, stepName: "Architecture Analysis" },
          { stepNumber: 3, stepName: "UI Design" },
          { stepNumber: 4, stepName: "Frontend Assembly" },
          { stepNumber: 5, stepName: "Backend Deployment" },
          { stepNumber: 6, stepName: "Completion" },
        ];
        
        for (const step of steps) {
          await createProjectStep({ projectId, ...step });
        }
        
        return { projectId };
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          name: z.string().optional(),
          appStoreLink: z.string().optional(),
          featureDescription: z.string().optional(),
          status: z.enum(["analyzing", "awaiting_design", "awaiting_assembly", "awaiting_backend", "completed"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { updateProject } = await import("./db");
        const { id, ...data } = input;
        await updateProject(id, ctx.user.id, data);
        return { success: true };
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const { deleteProject } = await import("./db");
        await deleteProject(input.id, ctx.user.id);
        return { success: true };
      }),
    uploadScreenshot: protectedProcedure
      .input(
        z.object({
          projectId: z.number(),
          fileData: z.string(), // base64
          fileName: z.string(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { getProjectById, createProjectScreenshot } = await import("./db");
        const { storagePut } = await import("./storage");
        
        // Verify project ownership
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        
        // Upload to S3
        const buffer = Buffer.from(input.fileData, "base64");
        const fileKey = `projects/${input.projectId}/screenshots/${Date.now()}-${input.fileName}`;
        const { url } = await storagePut(fileKey, buffer, "image/png");
        
        // Save to database
        await createProjectScreenshot({
          projectId: input.projectId,
          fileUrl: url,
          fileKey,
        });
        
        return { url };
      }),
    runAnalysis: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const { getProjectById, getUserApiKeys, getProjectScreenshots, createProjectAnalysis, updateProject } = await import("./db");
        const { decrypt } = await import("./encryption");
        const { runProjectAnalysis } = await import("./aiIntegration");
        
        // Get project
        const project = await getProjectById(input.projectId, ctx.user.id);
        if (!project) throw new Error("Project not found");
        
        // Get API keys
        const keys = await getUserApiKeys(ctx.user.id);
        const apiKeysMap = keys.reduce((acc, key) => {
          acc[key.keyName] = decrypt(key.keyValue);
          return acc;
        }, {} as Record<string, string>);
        
        // Check required keys
        if (!apiKeysMap.PERPLEXITY_API_KEY || !apiKeysMap.OPENAI_API_KEY || !apiKeysMap.GEMINI_API_KEY) {
          throw new Error("Missing required API keys. Please add PERPLEXITY_API_KEY, OPENAI_API_KEY, and GEMINI_API_KEY in Settings.");
        }
        
        // Get screenshots
        const screenshots = await getProjectScreenshots(input.projectId);
        
        // Run analysis
        const result = await runProjectAnalysis(
          {
            projectName: project.name,
            appStoreLink: project.appStoreLink || undefined,
            featureDescription: project.featureDescription || undefined,
            screenshotUrls: screenshots.map((s) => s.fileUrl),
          },
          {
            perplexity: apiKeysMap.PERPLEXITY_API_KEY,
            openai: apiKeysMap.OPENAI_API_KEY,
            gemini: apiKeysMap.GEMINI_API_KEY,
          }
        );
        
        // Save analysis
        await createProjectAnalysis({
          projectId: input.projectId,
          ...result,
        });
        
        // Update project status
        await updateProject(input.projectId, ctx.user.id, { status: "awaiting_design" });
        
        return { success: true };
      }),
    updateStep: protectedProcedure
      .input(
        z.object({
          stepId: z.number(),
          completed: z.boolean(),
          data: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { updateProjectStep } = await import("./db");
        await updateProjectStep(input.stepId, {
          completed: input.completed ? 1 : 0,
          data: input.data,
          completedAt: input.completed ? new Date() : undefined,
        });
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
