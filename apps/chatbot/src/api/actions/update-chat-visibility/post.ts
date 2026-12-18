import { serverActionEndpoint } from "@/lib/actions/server-action";
import { updateChatVisibility } from "@/server/chat-actions";

export default serverActionEndpoint(updateChatVisibility);
