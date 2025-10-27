import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, CheckCircle2, Circle, Loader2, Play, Copy } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "wouter";
import { toast } from "sonner";
import { format } from "date-fns";

const statusConfig = {
  analyzing: { label: "1. Analyzing", color: "bg-blue-100 text-blue-800", step: 1 },
  awaiting_design: { label: "2. Awaiting Design", color: "bg-yellow-100 text-yellow-800", step: 2 },
  awaiting_assembly: { label: "3. Awaiting Assembly", color: "bg-orange-100 text-orange-800", step: 3 },
  awaiting_backend: { label: "4. Awaiting Backend", color: "bg-purple-100 text-purple-800", step: 4 },
  completed: { label: "5. Completed", color: "bg-green-100 text-green-800", step: 5 },
};

export default function ProjectDetail() {
  const params = useParams<{ id: string }>();
  const projectId = parseInt(params.id || "0");
  const [figmaLink, setFigmaLink] = useState("");
  const [backendUrl, setBackendUrl] = useState("");
  const [checklist, setChecklist] = useState({
    importedFigma: false,
    connectedAuth: false,
    createdPages: false,
  });

  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.projects.get.useQuery({ id: projectId });

  const runAnalysisMutation = trpc.projects.runAnalysis.useMutation({
    onSuccess: () => {
      toast.success("Analysis completed successfully!");
      utils.projects.get.invalidate({ id: projectId });
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const updateProjectMutation = trpc.projects.update.useMutation({
    onSuccess: () => {
      toast.success("Project updated successfully!");
      utils.projects.get.invalidate({ id: projectId });
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard!");
  };

  const handleRunAnalysis = () => {
    runAnalysisMutation.mutate({ projectId });
  };

  const handleSaveFigmaLink = () => {
    if (!figmaLink.trim()) {
      toast.error("Please enter a Figma link");
      return;
    }
    updateProjectMutation.mutate({
      id: projectId,
      status: "awaiting_assembly",
    });
    toast.success("Figma link saved! Status updated to Awaiting Assembly");
  };

  const handleSaveBackendUrl = () => {
    if (!backendUrl.trim()) {
      toast.error("Please enter a backend URL");
      return;
    }
    updateProjectMutation.mutate({
      id: projectId,
      status: "completed",
    });
    toast.success("Backend URL saved! Project marked as completed");
  };

  const handleCompleteChecklist = () => {
    if (!checklist.importedFigma || !checklist.connectedAuth || !checklist.createdPages) {
      toast.error("Please complete all checklist items");
      return;
    }
    updateProjectMutation.mutate({
      id: projectId,
      status: "awaiting_backend",
    });
    toast.success("Checklist completed! Status updated to Awaiting Backend");
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </DashboardLayout>
    );
  }

  if (!data || !data.project) {
    return (
      <DashboardLayout>
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold">Project not found</h2>
          <Link href="/projects">
            <Button className="mt-4">Back to Projects</Button>
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const { project, analysis } = data;
  const status = statusConfig[project.status as keyof typeof statusConfig];
  const currentStep = status.step;

  return (
    <DashboardLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link href="/projects">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex-1">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold text-foreground">{project.name}</h1>
              <Badge className={status.color} variant="secondary">
                {status.label}
              </Badge>
            </div>
            <p className="text-muted-foreground mt-2">
              Created {format(new Date(project.createdAt), "MMMM d, yyyy")}
            </p>
          </div>
        </div>

        {/* Progress Timeline */}
        <Card>
          <CardHeader>
            <CardTitle>Workflow Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[
                { step: 1, title: "Architecture Analysis", status: "analyzing" },
                { step: 2, title: "UI Design", status: "awaiting_design" },
                { step: 3, title: "Frontend Assembly", status: "awaiting_assembly" },
                { step: 4, title: "Backend Deployment", status: "awaiting_backend" },
                { step: 5, title: "Completion", status: "completed" },
              ].map((item) => {
                const isCompleted = currentStep > item.step;
                const isCurrent = currentStep === item.step;
                return (
                  <div key={item.step} className="flex items-center gap-4">
                    {isCompleted ? (
                      <CheckCircle2 className="h-6 w-6 text-green-600" />
                    ) : isCurrent ? (
                      <Circle className="h-6 w-6 text-primary fill-primary" />
                    ) : (
                      <Circle className="h-6 w-6 text-muted-foreground" />
                    )}
                    <div className="flex-1">
                      <p className={`font-medium ${isCurrent ? "text-primary" : isCompleted ? "text-foreground" : "text-muted-foreground"}`}>
                        {item.title}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Workflow Steps */}
        <Tabs defaultValue="step1" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="step1">Analysis</TabsTrigger>
            <TabsTrigger value="step2">Design</TabsTrigger>
            <TabsTrigger value="step3">Assembly</TabsTrigger>
            <TabsTrigger value="step4">Backend</TabsTrigger>
          </TabsList>

          {/* Step 1: Analysis */}
          <TabsContent value="step1">
            <Card>
              <CardHeader>
                <CardTitle>Step 1: Architecture Analysis</CardTitle>
                <CardDescription>
                  Run AI-powered analysis to generate technical specifications
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!analysis ? (
                  <div className="text-center py-8 space-y-4">
                    <p className="text-muted-foreground">
                      Click the button below to start AI analysis using Perplexity, OpenAI, and Gemini
                    </p>
                    <Button
                      onClick={handleRunAnalysis}
                      disabled={runAnalysisMutation.isPending}
                      size="lg"
                    >
                      {runAnalysisMutation.isPending ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          Analyzing...
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 mr-2" />
                          Run Analysis
                        </>
                      )}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* DB Schema */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Label className="text-base font-semibold">Database Schema</Label>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard(analysis.dbSchema || "")}
                        >
                          <Copy className="h-4 w-4 mr-2" />
                          Copy
                        </Button>
                      </div>
                      <Textarea
                        value={analysis.dbSchema || ""}
                        readOnly
                        rows={10}
                        className="font-mono text-sm"
                      />
                    </div>

                    {/* API Logic */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Label className="text-base font-semibold">API Logic</Label>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard(analysis.apiLogic || "")}
                        >
                          <Copy className="h-4 w-4 mr-2" />
                          Copy
                        </Button>
                      </div>
                      <Textarea
                        value={analysis.apiLogic || ""}
                        readOnly
                        rows={10}
                        className="font-mono text-sm"
                      />
                    </div>

                    {/* Tech Recommendations */}
                    <div>
                      <Label className="text-base font-semibold">Technology Recommendations</Label>
                      <Textarea
                        value={analysis.techRecommendations || ""}
                        readOnly
                        rows={6}
                        className="mt-2"
                      />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Step 2: Design */}
          <TabsContent value="step2">
            <Card>
              <CardHeader>
                <CardTitle>Step 2: UI Design</CardTitle>
                <CardDescription>
                  Create your Figma design and provide the link
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="figmaLink">Figma Project Link</Label>
                  <Input
                    id="figmaLink"
                    placeholder="https://www.figma.com/file/..."
                    value={figmaLink}
                    onChange={(e) => setFigmaLink(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    After creating your Figma design, paste the link here
                  </p>
                </div>
                <Button onClick={handleSaveFigmaLink} disabled={updateProjectMutation.isPending}>
                  {updateProjectMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : null}
                  Save & Continue
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Step 3: Assembly */}
          <TabsContent value="step3">
            <Card>
              <CardHeader>
                <CardTitle>Step 3: Frontend Assembly</CardTitle>
                <CardDescription>
                  Complete these tasks in FlutterFlow
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="importedFigma"
                      checked={checklist.importedFigma}
                      onCheckedChange={(checked) =>
                        setChecklist({ ...checklist, importedFigma: checked as boolean })
                      }
                    />
                    <label htmlFor="importedFigma" className="text-sm cursor-pointer">
                      Imported Figma to FlutterFlow
                    </label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="connectedAuth"
                      checked={checklist.connectedAuth}
                      onCheckedChange={(checked) =>
                        setChecklist({ ...checklist, connectedAuth: checked as boolean })
                      }
                    />
                    <label htmlFor="connectedAuth" className="text-sm cursor-pointer">
                      Connected Supabase/Firebase Auth
                    </label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="createdPages"
                      checked={checklist.createdPages}
                      onCheckedChange={(checked) =>
                        setChecklist({ ...checklist, createdPages: checked as boolean })
                      }
                    />
                    <label htmlFor="createdPages" className="text-sm cursor-pointer">
                      Created main pages (Home, Upload, Profile)
                    </label>
                  </div>
                </div>
                <Button onClick={handleCompleteChecklist} disabled={updateProjectMutation.isPending}>
                  {updateProjectMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : null}
                  Complete & Continue
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Step 4: Backend */}
          <TabsContent value="step4">
            <Card>
              <CardHeader>
                <CardTitle>Step 4: Backend Deployment</CardTitle>
                <CardDescription>
                  Deploy your backend and provide the API URL
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="backendUrl">Deployed API URL</Label>
                  <Input
                    id="backendUrl"
                    placeholder="https://your-api.vercel.app"
                    value={backendUrl}
                    onChange={(e) => setBackendUrl(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    After deploying to Vercel/Railway, paste the API URL here
                  </p>
                </div>
                <Button onClick={handleSaveBackendUrl} disabled={updateProjectMutation.isPending}>
                  {updateProjectMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : null}
                  Complete Project
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}

