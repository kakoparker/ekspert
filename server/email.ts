// Resend Email Integration
// Using Replit's Resend connector for sending validation emails

import { Resend } from 'resend';

let connectionSettings: any;

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || (!connectionSettings.settings.api_key)) {
    throw new Error('Resend not connected');
  }
  return {
    apiKey: connectionSettings.settings.api_key, 
    fromEmail: connectionSettings.settings.from_email
  };
}

// WARNING: Never cache this client.
// Access tokens expire, so a new client must be created each time.
export async function getResendClient() {
  const { apiKey, fromEmail } = await getCredentials();
  return {
    client: new Resend(apiKey),
    fromEmail
  };
}

interface ValidationEmailParams {
  toEmail: string;
  clientName: string;
  companyName: string;
  userName: string;
  projectTitle: string;
  projectDescription: string;
  projectYear?: string;
  projectClient?: string;
  projectCountry?: string;
  validateUrl: string;
  rejectUrl: string;
}

export async function sendValidationEmail(params: ValidationEmailParams) {
  const { client, fromEmail } = await getResendClient();
  
  const projectDetails = [
    params.projectYear ? `Year: ${params.projectYear}` : null,
    params.projectClient ? `Client: ${params.projectClient}` : null,
    params.projectCountry ? `Country: ${params.projectCountry}` : null,
  ].filter(Boolean).join(' | ');

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Experience Validation Request</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0;">
        <h1 style="color: white; margin: 0; font-size: 24px;">Experience Validation Request</h1>
      </div>
      
      <div style="background: #f8f9fa; padding: 30px; border: 1px solid #e9ecef; border-top: none;">
        <p style="font-size: 16px; margin-top: 0;">Hello <strong>${params.clientName}</strong>,</p>
        
        <p><strong>${params.userName}</strong>, a member of <strong>${params.companyName}</strong>, has requested you to validate the following experience:</p>
        
        <div style="background: white; padding: 20px; border-radius: 8px; border-left: 4px solid #667eea; margin: 20px 0;">
          <h2 style="margin: 0 0 10px 0; color: #333; font-size: 18px;">${params.projectTitle}</h2>
          ${projectDetails ? `<p style="color: #666; font-size: 14px; margin: 5px 0;">${projectDetails}</p>` : ''}
          <p style="color: #555; margin: 15px 0 0 0;">${params.projectDescription}</p>
        </div>
        
        <p style="font-size: 16px; font-weight: 500;">Do you confirm that this experience is accurate?</p>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${params.validateUrl}" style="display: inline-block; background: #22c55e; color: white; padding: 14px 40px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px; margin-right: 15px;">
            ✓ VALIDATE
          </a>
          <a href="${params.rejectUrl}" style="display: inline-block; background: #ef4444; color: white; padding: 14px 40px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 16px;">
            ✗ REJECT
          </a>
        </div>
        
        <p style="color: #666; font-size: 14px; margin-top: 30px;">
          If you did not expect this email or have questions, you can simply ignore it.
        </p>
      </div>
      
      <div style="background: #333; color: #999; padding: 20px; border-radius: 0 0 10px 10px; text-align: center; font-size: 12px;">
        <p style="margin: 0;">Powered by ekspert.ai - AI-Powered Company Profiles</p>
      </div>
    </body>
    </html>
  `;

  const textContent = `
Hello ${params.clientName},

${params.userName}, a member of ${params.companyName}, has requested you to validate the following experience:

PROJECT: ${params.projectTitle}
${projectDetails}

${params.projectDescription}

Do you confirm that this experience is accurate?

To VALIDATE, visit: ${params.validateUrl}
To REJECT, visit: ${params.rejectUrl}

If you did not expect this email, you can simply ignore it.

---
Powered by ekspert.ai
  `;

  const result = await client.emails.send({
    from: fromEmail,
    to: params.toEmail,
    subject: `Experience Validation Request from ${params.companyName}`,
    html: htmlContent,
    text: textContent,
  });

  return result;
}
