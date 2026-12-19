// Optional UI theme of the designer (SCHEMA §30). Its own module so main.js can import it after the base styles:
// a glob written in main.js is hoisted above the other imports and the base rules would win.
import.meta.glob('/design/ui/theme.css', { eager: true });
