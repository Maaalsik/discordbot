const { Client, GatewayIntentBits, Partials, SlashCommandBuilder } = require('discord.js');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY); // Loads from environment variable
const fs = require('fs');
require('dotenv').config(); // Loads environment variables from a .env file

const token = process.env.DISCORD_BOT_TOKEN; // Loads from environment variable
const GUILD_ID = process.env.DISCORD_GUILD_ID; // Loads from environment variable

// Define bot intents
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.DirectMessages,
        GatewayIntentBits.MessageContent
    ],
    partials: [Partials.Channel, Partials.Message]
});

// The 'ready' event - bot is online
client.on('ready', async () => {
    console.log(`Logged in as ${client.user.tag}`);

    // Registering the SLASH command
    const command = new SlashCommandBuilder()
        .setName('pickup')
        .setDescription('Verifies a transaction and sends the product.')
        .addStringOption(option =>
            option.setName('transaction_id')
                .setDescription('The Stripe transaction ID')
                .setRequired(true)
        );

    try {
        await client.guilds.cache.get(GUILD_ID)?.commands.set([command]);
        console.log('The /pickup command has been registered.');
    } catch (error) {
        console.error('Error while registering command:', error);
    }
});

// The 'interactionCreate' event - handling commands
client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'pickup') {
        const transactionId = interaction.options.getString('transaction_id');

        await interaction.reply({ content: `Verifying transaction with ID: \`${transactionId}\`...`, ephemeral: true });

        try {
            const paymentIntent = await stripe.paymentIntents.retrieve(transactionId);

            if (paymentIntent.status === 'succeeded') {
                const user = interaction.user;
                await user.send(`Your transaction \`${transactionId}\` has been completed successfully. Here is your product:`);

                // Sending the TXT file (you need to create this file)
                const filePath = 'your_product.txt';
                if (fs.existsSync(filePath)) {
                    await user.send({ files: [filePath] });
                } else {
                    await user.send("Error: The product file was not found on the bot's server.");
                }

                await interaction.followUp({ content: "The product has been sent to your DMs!", ephemeral: true });

            } else if (paymentIntent.status === 'processing' || paymentIntent.status === 'requires_action') {
                await interaction.followUp({ content: "The transaction is pending. Please try again in 5 minutes.", ephemeral: true });

            } else if (paymentIntent.status === 'canceled' || paymentIntent.status === 'failed') {
                await interaction.followUp({ content: "The transaction was declined or canceled. Please contact support.", ephemeral: true });
            
            } else {
                await interaction.followUp({ content: `Transaction status: \`${paymentIntent.status}\`. Please contact support.`, ephemeral: true });
            }

        } catch (error) {
            console.error('Stripe Error:', error);
            await interaction.followUp({ content: `An error occurred during verification. Please ensure the transaction ID is correct.`, ephemeral: true });
        }
    }
});

client.login(token);