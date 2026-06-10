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
// Capture raw body buffer for CF HMAC verification, then manually parse JSON.
// express.raw() consumes the stream into req.body as a Buffer; if we then run
// express.json() it sees req.body already set and skips re-parsing. Instead we
// save the buffer as req.rawBody and parse it ourselves.
app.use((req, _res, next) => {
  express.raw({ type: "application/json", limit: "25mb" })(req, _res, () => {
    const buf = req.body as Buffer | undefined;
    if (Buffer.isBuffer(buf)) {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      try { req.body = JSON.parse(buf.toString("utf8")); } catch { req.body = {}; }
    }
    next();
  });
});
// Still handle non-JSON bodies (URL-encoded forms, etc.)
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
