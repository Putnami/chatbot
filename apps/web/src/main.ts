import { api, application, http, logger } from "@putnami/application";
import { storagePlugin, storageServer } from "@putnami/storage";
import { react } from "@putnami/web";
import { proxy } from "@/lib/proxy";

export const app = () =>
  application()
    .use(logger())
    .use(http().use(proxy))
    .use(storagePlugin())
    .use(storageServer())
    .use(api({ prefix: "/api" }))
    .use(react());
