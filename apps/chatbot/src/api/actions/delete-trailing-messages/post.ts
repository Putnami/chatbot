import { serverActionEndpoint } from "@/lib/actions/server-action";
import { deleteTrailingMessages } from "@/server/chat-actions";

export default serverActionEndpoint(deleteTrailingMessages);
