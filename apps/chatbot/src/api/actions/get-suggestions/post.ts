import { serverActionEndpoint } from "@/lib/actions/server-action";
import { getSuggestions } from "@/server/artifact-actions";

export default serverActionEndpoint(getSuggestions);
