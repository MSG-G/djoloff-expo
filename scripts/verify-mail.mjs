import nodemailer from "nodemailer";
const transport = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
  auth: { user: process.env.EXPO_MAIL_FROM, pass: process.env.GMAIL_APP_PASSWORD },
});
try {
  if (process.argv.includes("--send")) {
    const { readFileSync } = await import("node:fs");
    const message = JSON.parse(Buffer.from(readFileSync(0, "ascii"), "base64").toString("utf8"));
    const result = await transport.sendMail({
      from: { name: "Djoloff Relax", address: process.env.EXPO_MAIL_FROM },
      to: message.to,
      subject: message.subject,
      text: message.text,
      disableUrlAccess: true,
      disableFileAccess: true,
    });
    if (!result.accepted.length) throw Error("Envoi refuse");
  } else await transport.verify();
  console.log("Connexion Gmail vérifiée.");
} catch (error) {
  console.error("Échec de la vérification Gmail", error.code);
  process.exitCode = 1;
} finally {
  transport.close();
}
