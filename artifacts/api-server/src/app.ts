import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
// Capture raw body BEFORE JSON parsing so the webhook handler can verify CF HMAC signatures.
// express.raw() stores the body as a Buffer on req.body, then we move it to req.rawBody
// before express.json() overwrites req.body with the parsed object.
app.use((req, _res, next) => {
  express.raw({ type: "*/*", limit: "25mb" })(req, _res, () => {
    (req as express.Request & { rawBody?: Buffer }).rawBody = req.body as Buffer;
    next();
  });
});
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
