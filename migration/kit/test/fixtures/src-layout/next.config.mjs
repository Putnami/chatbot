const withPlugin = (c) => c;
/** @type {import('next').NextConfig} */
const config = { output: "standalone", async headers() { return []; } };
export default withPlugin(config);
