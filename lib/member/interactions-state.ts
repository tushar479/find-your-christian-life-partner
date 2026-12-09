export type MemberInteractionActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export const INITIAL_MEMBER_INTERACTION_ACTION_STATE: MemberInteractionActionState =
  {
    status: "idle",
    message: "",
  };
