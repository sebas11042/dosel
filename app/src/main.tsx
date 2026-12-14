import "maplibre-gl/dist/maplibre-gl.css";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AmplifyAccess } from "./AmplifyAccess";
import { amplifyRepository } from "./services/amplifyRepository";
import "./styles/app.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      {amplifyRepository.enabled && !new URLSearchParams(location.search).has("demo") ? <AmplifyAccess /> : <App />}
    </MotionConfig>
  </StrictMode>
);
