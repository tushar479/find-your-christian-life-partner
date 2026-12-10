export type MemberCommunicationActionState = {
  status: "idle" | "success" | "error";
  message: string;
  conversationId?: string;
};

export const INITIAL_MEMBER_COMMUNICATION_ACTION_STATE: MemberCommunicationActionState =
  {
    status: "idle",
    message: "",
  };
