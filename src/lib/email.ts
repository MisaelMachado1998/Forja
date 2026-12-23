import "server-only";
import { createTransport } from "nodemailer";
import { roleInfo, type Role } from "./permissions";

export type Email = { to: string; subject: string; text: string; button: { label: string; url: string }; note: string };

export const isEmailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.EMAIL_FROM);

/** Envia pelo servidor SMTP do .env. Lança erro se ele recusar ou não responder. */
export async function sendEmail(email: Email) {
  if (!isEmailConfigured()) throw new Error("Envio de e-mail não configurado (SMTP_HOST e EMAIL_FROM).");
  const port = Number(process.env.SMTP_PORT || 587);
  const transport = createTransport({
    host: process.env.SMTP_HOST,
    port,
    // A 465 já abre criptografada. A 587 começa aberta e precisa subir para TLS.
    secure: port === 465,
    requireTLS: port === 587,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    // Os padrões passam de 30 segundos, e quem convida espera a resposta na tela.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  await transport.sendMail({
    from: process.env.EMAIL_FROM,
    to: { name: "", address: email.to },
    subject: email.subject,
    text: `${email.text}\n\n${email.button.label}: ${email.button.url}\n\n${email.note}`,
    html: renderHtml(email),
  });
}

export const invitationEmail = (invite: {
  to: string;
  invitedBy: string;
  groupName: string;
  role: Role;
  url: string;
}): Email => ({
  to: invite.to,
  subject: `Convite para ${invite.groupName} no Forja`,
  text: `${invite.invitedBy} convidou você para ${invite.groupName} como ${roleInfo[invite.role].label}.`,
  button: { label: "Aceitar convite", url: invite.url },
  note: "O link vale 7 dias e só funciona para este e-mail. Se você não esperava este convite, ignore a mensagem.",
});

export const passwordResetEmail = (to: string, url: string): Email => ({
  to,
  subject: "Crie uma nova senha no Forja",
  text: "Recebemos um pedido para trocar a senha da sua conta.",
  button: { label: "Criar nova senha", url },
  note: "O link vale 1 hora e só pode ser usado uma vez. Se não foi você, ignore a mensagem: sua senha continua a mesma.",
});

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => entities[char]!);

// Estilos direto nas tags porque vários leitores de e-mail ignoram folhas de estilo.
const renderHtml = ({ text, button, note }: Email) => `<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;padding:32px 16px;background:#f5f6f8;font-family:Arial,sans-serif;color:#1f2430">
    <div style="max-width:440px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e4e6eb;border-radius:12px">
      <p style="margin:0 0 20px;font-size:18px;font-weight:bold">Forja</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5">${escapeHtml(text)}</p>
      <a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 20px;background:#4338ca;color:#ffffff;border-radius:8px;font-size:15px;font-weight:bold;text-decoration:none">${escapeHtml(button.label)}</a>
      <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#5b6170">${escapeHtml(note)}</p>
      <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#5b6170;word-break:break-all">Se o botão não abrir, copie este endereço: ${escapeHtml(button.url)}</p>
    </div>
  </body>
</html>`;
