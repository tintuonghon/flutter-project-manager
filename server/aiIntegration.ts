/**
 * AI Integration Module
 * Handles calls to Perplexity, OpenAI, and Gemini APIs for project analysis
 */

interface AnalysisInput {
  projectName: string;
  appStoreLink?: string;
  featureDescription?: string;
  screenshotUrls: string[];
}

interface AnalysisResult {
  perplexityOutput: string;
  openaiOutput: string;
  geminiMasterPrompt: string;
  dbSchema: string;
  apiLogic: string;
  techRecommendations: string;
}

/**
 * Step 1: Call Perplexity API for research and analysis
 */
async function callPerplexityAPI(input: AnalysisInput, apiKey: string): Promise<string> {
  const prompt = `Analyze this mobile app project:
Project Name: ${input.projectName}
${input.appStoreLink ? `App Store Link: ${input.appStoreLink}` : ""}
Feature Description: ${input.featureDescription || "Not provided"}

Research similar apps, identify key features, and provide a comprehensive analysis of:
1. Core functionality requirements
2. User flow and interactions
3. Data models needed
4. Technical considerations
5. Best practices for this type of app

Provide a detailed technical analysis.`;

  const response = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "llama-3.1-sonar-small-128k-online",
      messages: [
        {
          role: "system",
          content: "You are a mobile app architecture expert. Provide detailed technical analysis.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Perplexity API error: ${response.statusText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

/**
 * Step 2: Call OpenAI API to process Perplexity output
 */
async function callOpenAIAPI(perplexityOutput: string, input: AnalysisInput, apiKey: string): Promise<string> {
  const prompt = `Based on this analysis:

${perplexityOutput}

For the project "${input.projectName}", create a structured technical specification including:
1. Database schema design (tables, relationships, fields)
2. API endpoints needed (REST/GraphQL)
3. Authentication and authorization requirements
4. File storage requirements
5. Third-party integrations needed

Format the output as a structured document.`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: "You are a backend architect. Create detailed technical specifications.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API error: ${response.statusText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

/**
 * Step 3: Call Gemini API to create Master Prompt
 */
async function callGeminiAPI(
  perplexityOutput: string,
  openaiOutput: string,
  input: AnalysisInput,
  apiKey: string
): Promise<{ masterPrompt: string; dbSchema: string; apiLogic: string; techRecommendations: string }> {
  const prompt = `You are a technical architect creating a "Master Prompt" (implementation contract) for developers.

Project: ${input.projectName}

Initial Analysis:
${perplexityOutput}

Technical Specification:
${openaiOutput}

Create a comprehensive Master Prompt in the following format:

## DATABASE SCHEMA
Provide complete SQL schema with:
- Table definitions
- Relationships (foreign keys)
- Indexes
- Constraints

## API LOGIC
Provide detailed API specifications:
- Endpoint definitions
- Request/response formats
- Authentication flow
- Error handling
- Business logic for each endpoint

## TECHNOLOGY RECOMMENDATIONS
Recommend:
- Backend framework (Node.js/Python/etc.)
- Database (Supabase/Firebase/PostgreSQL)
- Authentication method
- File storage solution
- Deployment platform (Vercel/Railway/etc.)
- Third-party services needed

Format each section clearly with code examples where appropriate.`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: prompt,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 8192,
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini API error: ${response.statusText}`);
  }

  const data = await response.json();
  const fullOutput = data.candidates[0].content.parts[0].text;

  // Parse sections from the output
  const dbSchemaMatch = fullOutput.match(/## DATABASE SCHEMA([\s\S]*?)(?=## |$)/);
  const apiLogicMatch = fullOutput.match(/## API LOGIC([\s\S]*?)(?=## |$)/);
  const techRecommendationsMatch = fullOutput.match(/## TECHNOLOGY RECOMMENDATIONS([\s\S]*?)(?=## |$)/);

  return {
    masterPrompt: fullOutput,
    dbSchema: dbSchemaMatch ? dbSchemaMatch[1].trim() : "",
    apiLogic: apiLogicMatch ? apiLogicMatch[1].trim() : "",
    techRecommendations: techRecommendationsMatch ? techRecommendationsMatch[1].trim() : "",
  };
}

/**
 * Main function: Run complete analysis workflow
 */
export async function runProjectAnalysis(
  input: AnalysisInput,
  apiKeys: {
    perplexity: string;
    openai: string;
    gemini: string;
  }
): Promise<AnalysisResult> {
  // Step 1: Perplexity Analysis
  const perplexityOutput = await callPerplexityAPI(input, apiKeys.perplexity);

  // Step 2: OpenAI Processing
  const openaiOutput = await callOpenAIAPI(perplexityOutput, input, apiKeys.openai);

  // Step 3: Gemini Master Prompt
  const geminiResult = await callGeminiAPI(perplexityOutput, openaiOutput, input, apiKeys.gemini);

  return {
    perplexityOutput,
    openaiOutput,
    geminiMasterPrompt: geminiResult.masterPrompt,
    dbSchema: geminiResult.dbSchema,
    apiLogic: geminiResult.apiLogic,
    techRecommendations: geminiResult.techRecommendations,
  };
}

