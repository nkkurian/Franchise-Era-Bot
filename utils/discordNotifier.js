// utils/discordNotifier.js
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");

async function sendBidStatusEmbed(discordClient, channelId, offerData, actionType, commissionerName = "Agent", customMessage = "", mentionUser = false, teamRoleId = null) {
    console.log("  🤖 [BOT NOTIFIER] sendBidStatusEmbed invoked.");
    console.log("  🤖 [BOT NOTIFIER] Action:", actionType, "| Target Channel:", channelId);

    if (!discordClient) {
        console.error("  ❌ [BOT NOTIFIER] discordClient parameter is null/undefined.");
        return false;
    }
    if (!channelId) {
        console.error("  ❌ [BOT NOTIFIER] channelId parameter is null/undefined.");
        return false;
    }

    try {
        console.log(`  🤖 [BOT NOTIFIER] Fetching Discord channel ${channelId}...`);
        const channel = await discordClient.channels.fetch(String(channelId).trim());

        if (!channel) {
            console.error(`  ❌ [BOT NOTIFIER] Channel ID ${channelId} fetched but returned null.`);
            return false;
        }

        console.log(`  🤖 [BOT NOTIFIER] Channel found: #${channel.name} (${channel.guild?.name})`);

        const normalizedAction = String(actionType).toUpperCase();
        const signedConfig = {
            title: "⚡ CONTRACT SIGNED & APPROVED",
            color: 0x10B981,
            description: `**${offerData.to_player}** has officially signed with **${offerData.from_team}**!`
        };

        const actionConfigs = {
            ACCEPTED: signedConfig,
            SIGNED: signedConfig,
            DECLINED: {
                title: "❌ OFFER DECLINED",
                color: 0xEF4444,
                description: `Contract offer for **${offerData.to_player}** from **${offerData.from_team}** was declined.`
            },
            EXPIRED: {
                title: "⏰ BID EXPIRED",
                color: 0xF59E0B,
                description: `The pending offer for **${offerData.to_player}** from **${offerData.from_team}** has expired.`
            },
            TOP_OFFER: {
                title: "⭐ TOP OFFER UPDATE",
                color: 0xEAB308,
                description: customMessage || `Top offer status updated for **${offerData.to_player}** (**${offerData.from_team}**).`
            },
            MESSAGE: {
                title: `💬 AGENT UPDATE: ${offerData.to_player || "CONTRACT BID"}`,
                color: 0x06B6D4,
                description: customMessage || `Update regarding **${offerData.to_player}** for **${offerData.from_team}**.`
            },
            REVISED: {
                title: `📝 REVISED CONTRACT OFFER`,
                color: 0x3B82F6,
                description: customMessage || `**${offerData.from_team}** submitted revised terms for **${offerData.to_player}**.`
            },
            TEAM_REPLY: {
                title: `💬 TEAM REPLY: ${offerData.to_player || "CONTRACT BID"}`,
                color: 0x8B5CF6,
                description: customMessage || `**${offerData.from_team}** replied regarding **${offerData.to_player}**.`
            }
        };

        const config = actionConfigs[normalizedAction] || actionConfigs.MESSAGE;
        const aavFormatted = `$${(Number(offerData.aav) || 0).toLocaleString()}`;
        const totalValFormatted = `$${((Number(offerData.aav) || 0) * (Number(offerData.years) || 1)).toLocaleString()}`;

        const fields = [
            { name: "Target Player", value: offerData.to_player || "N/A", inline: true },
            { name: "Franchise", value: offerData.from_team || "N/A", inline: true },
            { name: "AAV / Duration", value: `${aavFormatted} / yr (${offerData.years} yrs)`, inline: true },
            { name: "Total Value", value: totalValFormatted, inline: true },
            { name: "Processed By", value: commissionerName, inline: true }
        ];

        if (customMessage && normalizedAction !== "MESSAGE" && normalizedAction !== "TOP_OFFER") {
            fields.push({ name: "Agent Note", value: `> ${customMessage}`, inline: false });
        }

        const embed = new EmbedBuilder()
            .setTitle(config.title)
            .setDescription(config.description)
            .setColor(config.color)
            .addFields(fields)
            .setFooter({ text: "Front Office Portal • Free Agency Sync" })
            .setTimestamp();

        const payload = { embeds: [embed] };
        if (mentionUser) {
            const mentionTarget = teamRoleId
                ? `<@&${teamRoleId}>`
                : (offerData.user_id ? `<@${offerData.user_id}>` : `**${offerData.from_team}**`);
            payload.content = `Attention ${mentionTarget}:`;
        }

        if (mentionUser && offerData.id && ["TOP_OFFER", "MESSAGE"].includes(normalizedAction)) {
            payload.components = [
                new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId(`revise_bid_${offerData.id}`)
                        .setLabel("Revise Offer")
                        .setEmoji("✏️")
                        .setStyle(ButtonStyle.Primary),
                    new ButtonBuilder()
                        .setCustomId(`reply_bid_${offerData.id}`)
                        .setLabel("Reply to Agent")
                        .setEmoji("💬")
                        .setStyle(ButtonStyle.Secondary)
                )
            ];
        }

        await channel.send(payload);
        console.log(`  ✅ [BOT NOTIFIER] Embed sent successfully!`);
        return true;

    } catch (err) {
        console.error("  ❌ [BOT NOTIFIER] Exception while fetching channel or sending message:", err);
        return false;
    }
}

async function sendDirectTeamAlert(discordClient, channelId, offerData, customMessage, commissionerName = "Commissioner") {
    if (!discordClient || !channelId) return false;

    try {
        const channel = await discordClient.channels.fetch(String(channelId).trim());
        if (!channel) return false;

        const embed = new EmbedBuilder()
            .setTitle(`💬 MESSAGE FROM ${(commissionerName || "AGENT").toUpperCase()}`)
            .setDescription(`**Target Player:** ${offerData.to_player || "N/A"}\n**Franchise:** ${offerData.from_team || "N/A"}\n\n**Message:**\n> ${customMessage}`)
            .setColor(0x06B6D4)
            .setFooter({ text: "Front Office Portal" })
            .setTimestamp();

        const userMention = offerData.user_id ? `<@${offerData.user_id}>` : `**${offerData.from_team}**`;
        await channel.send({ content: `Attention ${userMention}:`, embeds: [embed] });
        return true;
    } catch (err) {
        console.error("Error sending team alert embed:", err);
        return false;
    }
}

async function notifyTeamResponse(discordClient, supabase, offer, responseType = "REVISED", messageText = "") {
    if (!discordClient || !offer) return;

    const { data: leagueConfig } = await supabase
        .from("league_configs")
        .select("log_channel_id, sleeper_team_channels, agent_role_id")
        .eq("guild_id", offer.guild_id)
        .single();

    const agentLabel = offer.agent_assigned || "Agent";
    const noteText = messageText || offer.notes || "Updated response submitted.";

    // Save event into contract_offers.history
    const currentHistory = Array.isArray(offer.history) ? offer.history : [];
    const historyEntry = {
        sender: offer.from_team || "Team",
        role: "TEAM",
        type: responseType,
        text: responseType === "REVISED"
            ? `Revised offer to $${Number(offer.aav).toLocaleString("en-US")}/yr × ${offer.years} yrs${messageText ? ` — "${messageText}"` : ""}`
            : noteText,
        at: new Date().toISOString()
    };

    await supabase
        .from("contract_offers")
        .update({ history: [...currentHistory, historyEntry] })
        .eq("id", offer.id);

    // 1. Team's private channel
    const targetTeamName = (offer.from_team || "").trim().toLowerCase();
    let teamChannelId = null;
    if (leagueConfig?.sleeper_team_channels) {
        for (const entry of Object.values(leagueConfig.sleeper_team_channels)) {
            if (entry?.teamName?.trim().toLowerCase() === targetTeamName) {
                teamChannelId = entry.channelId;
                break;
            }
        }
    }

    if (teamChannelId) {
        await sendBidStatusEmbed(discordClient, teamChannelId, offer, responseType, agentLabel, noteText, false);
    }

    // 2. Logging channel + ping assigned agent
    if (leagueConfig?.log_channel_id) {
        await sendBidStatusEmbed(discordClient, leagueConfig.log_channel_id, offer, responseType, agentLabel, noteText, false);
        const logChannel = await discordClient.channels.fetch(String(leagueConfig.log_channel_id).trim()).catch(() => null);
        const agentPing = offer.agent_discord_id
            ? `<@${offer.agent_discord_id}>`
            : (leagueConfig.agent_role_id ? `<@&${leagueConfig.agent_role_id}>` : agentLabel);

        if (logChannel) {
            const actionLabel = responseType === "TEAM_REPLY" ? "replied to" : "revised their offer for";
            await logChannel.send({ content: `🔔 ${agentPing} — **${offer.from_team}** ${actionLabel} **${offer.to_player}**!` });
        }
    }
}

module.exports = { sendBidStatusEmbed, sendDirectTeamAlert, notifyTeamResponse };