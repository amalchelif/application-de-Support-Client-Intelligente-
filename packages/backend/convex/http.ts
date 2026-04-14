import { httpRouter } from "convex/server";
import { catalog } from "./public/webhooks";
import { facebook } from "./public/socialWebhooks";

const http = httpRouter();

http.route({
  path: "/webhooks/catalog",
  method: "POST",
  handler: catalog,
});

http.route({
  path: "/webhooks/facebook",
  method: "GET",
  handler: facebook,
});

http.route({
  path: "/webhooks/facebook",
  method: "POST",
  handler: facebook,
});

export default http;
