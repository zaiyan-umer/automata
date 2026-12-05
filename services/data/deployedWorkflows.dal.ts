import { eq, desc } from "drizzle-orm";
import { db } from "../../db/connection";
import { deployedWorkflows } from "../../db/schema/deployed_workflows";

export const getDeployedWorkflowsByConversationId = async (conversationId: string) => {
  return await db
    .select()
    .from(deployedWorkflows)
    .where(eq(deployedWorkflows.conversationId, conversationId))
    .orderBy(desc(deployedWorkflows.createdAt));
};

export const insertDeployedWorkflow = async (data: {
  conversationId: string;
  n8nWorkflowId: string;
  name: string;
  workflowJson: any;
  status?: string;
}) => {
  const [newWorkflow] = await db
    .insert(deployedWorkflows)
    .values(data)
    .returning();
  return newWorkflow;
};