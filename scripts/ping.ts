// Отправляет произвольное сообщение в Telegram: node scripts/ping.ts "текст"
import { sendTelegram } from "../src/integrations/telegram.ts";

const text = process.argv[2];
if (!text) {throw new Error('usage: node scripts/ping.ts "текст"');}
await sendTelegram(text);
console.log("sent");
