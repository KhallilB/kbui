import { configure } from "storybook/test";

// WebKit without a GPU stalls frames past 1s, so transitions finish late; stuck overlays still fail.
configure({ asyncUtilTimeout: 5000 });
