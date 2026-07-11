import express from "express";
import { google } from "googleapis";
import dotenv, { configDotenv } from "dotenv";
import GoogleToken from "../model/GoogleToken.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

const router = express.Router();

dotenv.config();

console.log("🚨 SANITY CHECK - ID IS:", process.env.GOOGLE_CLIENT_ID);

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI,
);

router.get("/google", (req, res) => {
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline", // get a refresh token so u stay logged In
    prompt: "consent", //forces the consent screen to show
    scope: ["https://www.googleapis.com/auth/gmail.readonly"], // read only access
  });

  res.redirect(url);
});

router.get("/google/callback", async (req, res) => {
  const { code } = req.query;

  try {
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const gmail = google.gmail({ version: "v1", auth: oauth2Client });
    const profile = await gmail.users.getProfile({ userId: "me" });
    const userEmail = profile.data.emailAddress;

    await GoogleToken.findOneAndUpdate(
      { email: userEmail },
      {
        email: userEmail,
        access_token: tokens.access_token,
        ...(tokens.refresh_token && { refresh_token: tokens.refresh_token }),
        scope: tokens.scope,
        token_type: tokens.token_type,
        expiry_date: tokens.expiry_date,
      },

      {
        upsert: true,
        new: true,
      },
    );

    console.log("🎉 GOOGLE HANDSHAKE SUCCESSFUL! Tokens secured:");

    res.redirect("http://localhost:5173/");

    res.send(
      "<h1>Authentication Successful!</h1><p>You can close this tab and check your VS Code terminal.</p>",
    );
  } catch (error) {
    console.error("Authentication failed:", error);
    res.status(500).send("Authentication failed. Check your terminal.");
  }
});

router.get("/gmail/test", async (req, res) => {
  try {
    const gmail = google.gmail({ version: "v1", auth: oauth2Client });

    const profile = await gmail.users.getProfile({
      userId: "me",
    });

    res.json({
      status: "🟢 ONLINE",
      message: "Matrix Breach Successful. We are inside.",
      emailAddress: profile.data.emailAddress,
      totalEmailsInInbox: profile.data.messagesTotal,
    });
  } catch (error) {
    console.error("Gmail API Error:", error);
    res
      .status(500)
      .json({ error: "Failed to read Gmail. Did you log in first?" });
  }
});
router.get("/gmail/sync", async (req, res) => {
  const targetEmail = req.query.email;
  const allowedAdmins = process.env.ADMIN_EMAILS.split(",");

  if (!targetEmail) {
    return res.status(400).json({ error: "Please provide an email to sync!" });
  }

  const ADMIN_WHITELIST = ["aryanagarwal858@gmail.com", "arun128@gmail.com"];

  if (!ADMIN_WHITELIST.includes(targetEmail.trim().toLowerCase())) {
    console.warn(`🚨 Unauthorized sync attempt blocked for: ${targetEmail}`);
    return res.status(403).json({
      error: "Access Denied. This email is not on the Admin Whitelist.",
    });
  }

  try {
    const tokenData = await GoogleToken.findOne({ email: targetEmail });
    if (!tokenData) {
      return res.status(403).json({
        error: `No active credentials found for ${targetEmail}. Please authenticate.`,
      });
    }

    oauth2Client.setCredentials({
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token,
    });

    const gmail = google.gmail({ version: "v1", auth: oauth2Client });

    let allMessages = [];
    let nextPageToken = null;
    let pagesFetched = 0;
    const MAX_PAGES = 5;

    console.log(`📡 Initiating deep scan for ${targetEmail}...`);
    do {
      const response = await gmail.users.messages.list({
        userId: "me",
        q: '(subject:("application" OR "interview" OR "assessment" OR "candidacy" OR "offer" OR "hiring" OR "update" OR "status" OR "action required") OR "thank you for applying" OR "regret to inform" OR "interview invitation" OR "coding challenge" OR "offer letter" OR "shortlisted") -in:sent -category:promotions -category:social -from:(github.com OR icicibank.com OR amazonpay.in OR thinkific.com OR medium.com OR quora.com)',
        maxResults: 100,
        pageToken: nextPageToken,
      });

      if (response.data.messages) {
        allMessages = allMessages.concat(response.data.messages);
      }

      nextPageToken = response.data.nextPageToken;
      pagesFetched++;
    } while (nextPageToken && pagesFetched < MAX_PAGES);

    if (allMessages.length === 0) {
      return res.json({ message: `Sync complete: No job emails found.` });
    }

    console.log(
      `📦 Deep scan complete. Processing ${allMessages.length} raw emails...`,
    );

    const parsedEmails = await Promise.all(
      allMessages.map(async (msg) => {
        try {
          const detail = await gmail.users.messages.get({
            userId: "me",
            id: msg.id,
            format: "full",
          });

          const headers = detail.data.payload.headers;
          const subject =
            headers.find((h) => h.name === "Subject")?.value || "No Subject";
          const from =
            headers.find((h) => h.name === "From")?.value || "Unknown Sender";
          const date =
            headers.find((h) => h.name === "Date")?.value || "Unknown Date";

          // 🚀 DOMAIN EXTRACTION
          const domainMatch = from.match(/@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
          const domain = domainMatch ? domainMatch[1].toLowerCase() : null;

          return {
            messageId: msg.id,
            sender: from,
            senderDomain: domain,
            subject: subject,
            dateReceived: date,
            snippet: detail.data.snippet,
          };
        } catch (err) {
          return null;
        }
      }),
    );

    const cleanEmails = parsedEmails.filter((email) => email !== null);
    console.log(`🧠 Sending ${cleanEmails.length} emails to Gemini AI...`);

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: "gemini-3-flash-preview",
      generationConfig: { responseMimeType: "application/json" },
    });

    // 🚀 UPGRADED: Semantic Reasoning & Domain Pass-through
    const prompt = `
      You are an elite, strict data extraction engine. Analyze these raw job application emails.

      CRITICAL RULES:
      1. ONLY extract CONFIRMED job applications, interview invites, or official status updates (offers/rejections).
      2. IGNORE generic marketing spam, newsletters, and automated job board matches.
      3. 🚨 REJECTION IS ABOUT INTENT, NOT KEYWORDS: Read the email's overall message. If the core outcome is that the candidate will NOT move forward—regardless of exact wording—status MUST be "Rejected". This holds EVEN IF the email also references a past assessment or "selection process" step already completed. Mentioning the process is not the same as advancing in it. When signals conflict, Rejected wins.
      4. If an email mentions an assessment, coding test, or HireVue AND contains no rejection intent per Rule 3, classify as "Interview".
      5. 🚨 COMPANY ALIASING: Use the commonly recognized brand name, not the legal entity name (e.g. "TCS" not "Tata Consultancy Services").
      6. Extract ONLY the primary job location (a single city). Do NOT include "Remote" if a physical city is listed.
      7. Before deciding "status", fill a "reasoning" field with ONE sentence on what the email is actually saying, THEN commit to status.
      8. Pass through the exact 'senderDomain' provided in the email data. If not provided, output null.

      Return ONLY a raw JSON array (no markdown fences, no preamble) of objects with this exact structure:
      {"reasoning": "string", "senderDomain": "string", "companyName": "string", "jobRole": "string", "status": "Applied | Interview | Rejected | Offer", "date": "string", "location": "string"}

      Emails: ${JSON.stringify(cleanEmails)}
    `;

    const aiResult = await model.generateContent(prompt);

    // 🚀 UPGRADED: Bulletproof JSON Parser
    function parseAIResponse(rawText) {
      const cleaned = rawText
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "");
      try {
        const parsed = JSON.parse(cleaned);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        console.error(
          "AI JSON parse failed:",
          e.message,
          cleaned.slice(0, 200),
        );
        return [];
      }
    }

    const structuredJobData = parseAIResponse(aiResult.response.text());

    // 🚀 UPGRADED: Dynamic Deduplication (Domain First -> Fallback to Regex Stripper)
    const uniqueJobsMap = new Map();
    const STATUS_MAP = { applied: 1, interview: 2, rejected: 3, offer: 4 };

    const companyAliases = {
      "tata consultancy services": "tcs",
      "tata consultancy": "tcs",
      "amazon web services": "amazon",
      "amazon.com": "amazon",
      "hewlett packard": "hp",
      "hewlett packard enterprise": "hpe",
      "ibm talent acquisition": "ibm",
      "international business machines": "ibm",
    };
    const DISPLAY_NAMES = {
      tcs: "TCS",
      ibm: "IBM",
      hp: "HP",
      hpe: "HPE",
      amazon: "Amazon",
    };
    const LEGAL_SUFFIXES =
      /\b(pvt\.?|private|ltd\.?|limited|inc\.?|incorporated|corp\.?|corporation|llc|llp|technologies|technology|solutions|consultancy|services|group)\b/gi;
    const PUBLIC_DOMAINS = new Set([
      "gmail.com",
      "yahoo.com",
      "outlook.com",
      "hotmail.com",
      "icloud.com",
    ]);

    function titleCase(s) {
      return s.replace(
        /\w\S*/g,
        (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
      );
    }

    function normalizeCompanyKey(rawName) {
      const n = String(rawName || "unknown")
        .toLowerCase()
        .trim();
      if (companyAliases[n]) return companyAliases[n];
      const core = n
        .replace(LEGAL_SUFFIXES, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
      return companyAliases[core] || core || n;
    }

    function normalizeStatus(status) {
      const s = String(status || "")
        .toLowerCase()
        .trim();
      if (STATUS_MAP[s]) return s;
      if (s.startsWith("reject")) return "rejected";
      if (s.startsWith("interview") || s.startsWith("assess"))
        return "interview";
      if (s.startsWith("offer")) return "offer";
      return "applied";
    }

    for (const job of structuredJobData) {
      delete job.reasoning; // Keep payload clean

      // DOMAIN OVERRIDE: If the sender isn't a public email, use their domain as the absolute source of truth.
      let key;
      if (
        job.senderDomain &&
        !PUBLIC_DOMAINS.has(job.senderDomain.toLowerCase())
      ) {
        key = job.senderDomain.toLowerCase();
      } else {
        key = normalizeCompanyKey(job.companyName);
      }

      const displayCompany =
        DISPLAY_NAMES[normalizeCompanyKey(job.companyName)] ||
        titleCase(job.companyName || key);
      const statusKey = normalizeStatus(job.status);
      const statusVal = STATUS_MAP[statusKey];
      const jobDate = new Date(job.date).getTime();

      if (!uniqueJobsMap.has(key)) {
        job.companyName = displayCompany;
        job.status = statusKey[0].toUpperCase() + statusKey.slice(1);
        uniqueJobsMap.set(key, job);
      } else {
        const existingJob = uniqueJobsMap.get(key);
        const existingStatusVal =
          STATUS_MAP[normalizeStatus(existingJob.status)];
        const existingDate = new Date(existingJob.date).getTime();

        // MERGE RULE 1: Highest Status Wins
        if (statusVal > existingStatusVal) {
          existingJob.status = statusKey[0].toUpperCase() + statusKey.slice(1);
        }

        // MERGE RULE 2: Valid && Newest Date Wins
        const newValid = !isNaN(jobDate);
        const oldValid = !isNaN(existingDate);
        if (newValid && (!oldValid || jobDate > existingDate)) {
          existingJob.date = job.date;
          existingJob.jobRole = job.jobRole;
        }

        uniqueJobsMap.set(key, existingJob);
      }
    }

    const uniqueJobs = Array.from(uniqueJobsMap.values());

    res.json({
      status: `🟢 AI SYNC SUCCESS for ${targetEmail}`,
      rawEmailsScanned: cleanEmails.length,
      jobsFound: uniqueJobs.length,
      trackedApplications: uniqueJobs,
    });
  } catch (error) {
    console.error(`Sync error for ${targetEmail}:`, error.message || error);
    if (
      error.message &&
      (error.message.includes("invalid_grant") ||
        error.message.includes("revoked"))
    ) {
      await GoogleToken.deleteOne({ email: targetEmail });
      return res.status(403).json({
        error: "Google token expired or revoked. Forcing re-authentication.",
      });
    }
    res.status(500).json({
      error: "Internal processing error during sync script execution.",
    });
  }
});
export default router;
