// The Putnami application of the migrated Next.js app. Checked against
// @putnami/application 0.7.1 and @putnami/web 0.7.1.
import { api, application, http, logger } from "@putnami/application";
import { react } from "@putnami/web";

export const app = () =>
  application()
    .use(logger())
    .use(http())
    {{apiUse}}
    .use(react());
