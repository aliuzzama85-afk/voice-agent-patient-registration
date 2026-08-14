# Vapi Setup (you do this — Claude can't create accounts)

1. **Create account**: go to vapi.ai, sign up (free trial, no card needed to start).
2. **Get a phone number**: Dashboard → Phone Numbers → "Free Vapi Number" (fastest for a demo/US number).
3. **Get your Private API key**: Settings → API Keys (only needed if configuring via API instead of the dashboard UI).
4. **Deploy the backend first** (see README.md "Deploy" section) — you need a live public URL
   before Vapi can call your webhook.
5. **Create the assistant** in the Vapi dashboard:
   - Model: any (GPT-4o / Claude / etc.)
   - System Prompt: paste from `VAPI_ASSISTANT_CONFIG.md`
   - Add the two Custom Tools (`find_patient_by_phone`, `save_patient`) from the same file,
     pointing their Server URL at `https://YOUR_DEPLOYED_URL/webhook/vapi`
   - Attach the assistant to your phone number.
6. **Call the number** and test end-to-end.
