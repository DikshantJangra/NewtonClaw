import { google } from 'googleapis';
import http from 'http';
import open from 'open';
import { getLocalUser, updateLocalUser } from '../config/store.js';
import dotenv from 'dotenv';
dotenv.config();

// These are your "NewtonClaw Official" App Credentials
const DEFAULT_CLIENT_ID = "YOUR_PUBLIC_CLIENT_ID_HERE.apps.googleusercontent.com";
const DEFAULT_CLIENT_SECRET = "YOUR_PUBLIC_CLIENT_SECRET_HERE";

let oauth2Client: any = null;

export const getGoogleOAuthClient = (): any => {
  if (oauth2Client) return oauth2Client;

  // Priority 1: Environment variables (for you, the dev)
  // Priority 2: Hardcoded defaults (for your npx users)
  const clientId = process.env.GOOGLE_CLIENT_ID || DEFAULT_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || DEFAULT_CLIENT_SECRET;

  // Use a dynamic redirect URI for local npx use
  const redirectUri = "http://localhost:8080"; 

  oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    redirectUri
  );

  // Set up the Auto-Refresher hook
  oauth2Client.on('tokens', (tokens: any) => {
    const user = getLocalUser();
    
    // Create updates object
    const authUpdates = { ...(user.googleAuth || { calendar_id: 'primary' }) };
    
    if (tokens.refresh_token) {
      authUpdates.refresh_token = tokens.refresh_token;
    }
    if (tokens.access_token) {
      authUpdates.access_token = tokens.access_token;
    }
    if (tokens.expiry_date) {
      authUpdates.expiry_date = tokens.expiry_date;
    }
    
    updateLocalUser({ googleAuth: authUpdates as any });
  });

  // Load existing tokens from store if they exist
  const user = getLocalUser();
  if (user.googleAuth && user.googleAuth.refresh_token) {
    oauth2Client.setCredentials({
      refresh_token: user.googleAuth.refresh_token,
      access_token: user.googleAuth.access_token || undefined,
      expiry_date: user.googleAuth.expiry_date || undefined
    });
  }

  return oauth2Client;
};

export const generateLoginUrl = (): string => {
  const client = getGoogleOAuthClient();
  return client.generateAuthUrl({
    access_type: 'offline', // Required to get a refresh token
    prompt: 'consent',      // Force consent to always get a refresh token
    scope: ['https://www.googleapis.com/auth/calendar.events']
  });
};

export const exchangeCodeForTokens = async (code: string): Promise<void> => {
  const client = getGoogleOAuthClient();
  const { tokens } = await client.getToken(code);
  
  // setCredentials will automatically trigger our 'tokens' event listener
  // which will save them to the local store!
  client.setCredentials(tokens);
};

export const base32Id = (hash: string): string => {
  // Google Calendar IDs must be base32hex (a-v, 0-9). Hex conversion is safe.
  // Prefixing 'n' to ensure it starts with a letter as per some API requirements.
  return 'n' + Buffer.from(hash).toString('hex').toLowerCase();
};

export const upsertEvent = async (calendarId: string, eventId: string, eventDetails: any): Promise<void> => {
  const client = getGoogleOAuthClient();
  const calendar = google.calendar({ version: 'v3', auth: client });
  
  try {
    await calendar.events.patch({
      calendarId,
      eventId,
      requestBody: eventDetails,
      upsert: true
    } as any);
  } catch (error: any) {
    // If patch fails because the event doesn't exist (404), fallback to insert
    if (error.code === 404) {
      await calendar.events.insert({
        calendarId,
        requestBody: {
          id: eventId,
          ...eventDetails
        }
      });
    } else {
      throw error;
    }
  }
};

export const listenForCodeAndExchange = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    const url = generateLoginUrl();
    
    // Create a local server to catch the redirect
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '', 'http://localhost:8080');
        const code = reqUrl.searchParams.get('code');
        
        if (code) {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(`
            <div style="font-family: sans-serif; text-align: center; margin-top: 50px;">
              <h1 style="color: #4CAF50;">Authorization Successful! ✅</h1>
              <p>NewtonClaw is now linked to your Google Calendar.</p>
              <p style="color: #777;">You can safely close this tab and return to your terminal.</p>
            </div>
          `);
          server.close();
          
          await exchangeCodeForTokens(code);
          resolve();
        } else if (reqUrl.pathname === '/') {
          // If no code is present on the root path, fail explicitly
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<h1>Missing Code ❌</h1><p>No authorization code found in the URL. Please try again.</p>');
          server.close();
          reject(new Error("No code found in redirect URL"));
        }
      } catch (err) {
        server.close();
        reject(err);
      }
    });

    server.listen(8080, async () => {
      try {
        // Automatically launch the browser
        await open(url);
      } catch (err) {
        server.close();
        reject(err);
      }
    });

    // Auto-timeout after 3 minutes if user abandons the flow
    setTimeout(() => {
      server.close();
      reject(new Error('Authentication timed out after 3 minutes.'));
    }, 180000);
  });
};

