import express from "express";
import dotenv from "dotenv";
dotenv.config();
import { GoogleGenAI } from "@google/genai";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatGroq } from "@langchain/groq";
import { TavilySearch } from "@langchain/tavily";
import { createAgent, tool } from "langchain";
import z from "zod";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { END, MessagesAnnotation, StateGraph } from "@langchain/langgraph";
const app = express();
const port = process.env.PORT;
app.use(express.json());
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// const main =async()=>{
//     const interaction = await ai.interactions.create({
//       model: "gemini-3.8-flash",
//       input: "what is js",
//       stream: true,
//     });
//     for await (const event of interaction) {
//     if (event.event_type === "step.delta") {
//         if (event.delta.type === "text") {
//             process.stdout.write(event.delta.text);
//         }
//     }
// }

// }
// main()
// -------------------PROJECT--------------------
// app.post("/chat",async(req,res)=>{
//     const {prompt}=req.body
//     const result=await ai.interactions.create({
//         model:"gemini-3.6-flash",
//         input:prompt
//     })
//     return res.json(result.output_text)
// })

// Langchain
// app.post("/chat",async(req,res)=>{
//     const {prompt}=req.body
//     const llm =new ChatGroq({
//         model:"openai/gpt-oss-120b",
//         temperature:0
//     })
//     const result=await llm.invoke([
//         ["system","i am jarvis"],
//         ["human",prompt]
//     ])
//     return res.json(result.content)
// })

const tool1 = new TavilySearch({
  maxResults: 5,
  topic: "general",
});
// custom tool
const tool3 = tool(
  ({ email, content }) => {
    return `email send ${email} and ${content} `;
  },
  {
    name: "email_sender",
    description: "send email ",
    schema: z.object({
      email: z.string(),
      content: z.string(),
    }),
  },
);
const tool2 = tool(
  ({ a, b }) => {
    return `addition of ${a} and ${b} = ${7} `;
  },
  {
    name: "additional_tool",
    description: "use this tool for addition for two numbers",
    schema: z.object({
      a: z.number(),
      b: z.number(),
    }),
  },
);
const tools = [tool1, tool2, tool3];

const llm = new ChatGroq({
  model: "openai/gpt-oss-120b",
}).bindTools(tools);

const toolNodes = new ToolNode(tools);
const agent = async (state) => {
  const result = await llm.invoke(state.messages);
  return {
    messages: [result],
  };
};
const shouldContinue = (state) => {
  const last = state.messages[state.messages.length - 1];
  if (last?.tool_calls?.length > 0) return "tool_node";
  return END;
};
const graph = new StateGraph(MessagesAnnotation)
   .addNode("agent", agent)
  .addNode("tool_node", toolNodes)
  .addEdge("__start__", "agent")
  .addConditionalEdges("agent", shouldContinue, ["tool_node", END])
  .addEdge("tool_node", "agent")          // loop wapas agent par
  .compile();
app.post("/chat", async (req, res) => {
  const { prompt } = req.body;
  // const agent=createAgent({
  //     model:llm,
  //     tools:[tool1,tool2,tool3]
  // })
  // const result=await agent.invoke({
  //     messages:[
  //         {
  //             role:"human",
  //             content:prompt
  //         }
  //     ]
  // })
  // console.log(result.messages[result.messages.length-1].content)
  // return res.json(result.messages[result.messages.length-1].content)
  const result = await graph.invoke({
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
  });
  console.log(result.messages);
  return res.json(result.messages[result.messages.length - 1].content);
});

app.listen(port, () => {
  console.log("Server is running PORT", port);
});
