# Unblur — Vercel deployment

This is the updated Unblur app, based on the supplied `index(7).html` file.

## What changed

- Added voice dictation to Copilot with English (India), Tamil, and Hindi language choices.
- Voice input uses the browser Speech Recognition API; it does not need a separate API key. Browser support and microphone permission are required. Use the deployed HTTPS site and try Chrome if the feature is unavailable.
- All Groq requests now go to `/api/copilot` on the same Vercel project.
- The Groq secret is read only by the serverless function from `GROQ_API_KEY`. No key is embedded in the HTML or saved in browser local storage.
- Existing Unblur tools and browser-based project data are retained.

## Deploy to GitHub and Vercel

1. Create a new GitHub repository.
2. Upload the contents of this folder to the repository root. The root must contain `index.html`, `api/`, and `vercel.json`.
3. In Vercel, choose **Add New → Project**, import that GitHub repository, and deploy. The site can deploy before the Groq key is added; AI calls will show a configuration message until the key is set.
4. After deployment, open **Vercel → Project → Settings → Environment Variables**.
5. Add an environment variable:
   - Name: `GROQ_API_KEY`
   - Value: your GroqCloud API key
   - Environments: Production (also select Preview if you want AI to work on preview deployments)
6. Save the variable, then go to **Deployments** and redeploy the latest deployment so the function receives the new variable.
7. Open your deployed site, open Copilot, and test a typed message. Then test the microphone button and allow microphone access when the browser asks.

## Optional model setting

The server defaults to `llama-3.3-70b-versatile`. If that model is unavailable in your Groq account, add `GROQ_MODEL` as another Vercel Environment Variable with a currently supported Groq chat model ID, then redeploy.

## Important security notes

- Never paste the Groq key into `index.html`, any frontend JavaScript, GitHub files, or a variable prefixed with `VITE_` / `NEXT_PUBLIC_`.
- If a key is accidentally committed or shared, revoke it in GroqCloud and create a replacement.
- The included API route has a basic best-effort per-instance request limit and same-origin check. These are not full authentication or globally shared rate limiting. If you make the app public and usage grows, add a shared rate-limit store and abuse controls before relying on it for unrestricted public traffic.
- Voice recognition support depends on the browser. Some browser implementations may process speech using their own remote service; this is separate from the Groq chat API.

## Project Planner and Document Analyzer

- **Project planner** and **Document analyzer** are in the menu under "Project AI". Both call the same `/api/copilot` function; no key is in the browser.
- `api/copilot.js` now accepts an optional `max_tokens` (capped at 3500) and longer messages (24,000 characters) so these tools can return full plans and read documents. Existing Copilot calls are unchanged.
- When AI is unavailable, the planner shows a generic labelled template and the analyzer uses keyword matching. Both say so on screen.
- PDF and DOCX reading loads pdf.js and mammoth from cdnjs only when a file is uploaded. TXT works without them.
