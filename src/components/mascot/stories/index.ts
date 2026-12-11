import { bicycle } from "./bicycle";
import { filming } from "./filming";
import { gamepad } from "./gamepad";
import type { Story } from "./kit";
import { plant } from "./plant";
import { read } from "./read";
import { stroll } from "./stroll";

/** every story the waiting screen can play */
export const STORIES: Story[] = [read, stroll, bicycle, gamepad, filming, plant];
