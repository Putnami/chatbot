import { revalidatePath } from "next/cache";
const Settings = () => <p>{String(revalidatePath)}</p>;
export default Settings;
