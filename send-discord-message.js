require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');

const token = process.env.DISCORD_TOKEN;
const channelId = process.env.DISCORD_CHANNEL_ID;
const msg = process.argv.slice(2).join(' ') || 'No message.';

if (!token || !channelId) {
  console.error('DISCORD_TOKEN and DISCORD_CHANNEL_ID required in .env');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once('ready', async () => {
  try {
    const ch = await client.channels.fetch(channelId);
    await ch.send(msg);
  } catch (e) {
    console.error(e.message);
  } finally {
    client.destroy();
    process.exit(0);
  }
});
client.login(token).catch((e) => {
  console.error('Login failed:', e.message);
  process.exit(1);
});
