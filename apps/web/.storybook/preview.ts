import type { Preview } from "@storybook/react-vite";
import "../src/styles/global.css";
import "../src/styles/visual-lab.css";

const preview: Preview = {
  parameters: {
    layout: "fullscreen",
    a11y: {
      test: "error"
    },
    options: {
      storySort: {
        order: ["Visual Lab"]
      }
    }
  }
};

export default preview;
