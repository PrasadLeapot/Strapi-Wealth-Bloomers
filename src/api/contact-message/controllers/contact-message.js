
"use strict";

const CONTACT_UID = "api::contact-message.contact-message";

const escapeHtml = (value = "") => {
  const replacements = new Map([
    ["&", "&amp;"],
    ["<", "&lt;"],
    [">", "&gt;"],
    ['"', "&quot;"],
    ["'", "&#039;"],
  ]);

  return String(value).replace(/[&<>"']/g, (char) => {
    return replacements.get(char) || char;
  });
};

// Send notification asynchronously
const sendContactNotification = async (data) => {
  const {
    fullName,
    email,
    phone,
    subject,
    message,
  } = data;

  const safeName = escapeHtml(fullName);
  const safeEmail = escapeHtml(email);
  const safePhone = escapeHtml(phone || "Not provided");
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message).replace(
    /\r?\n/g,
    "<br>"
  );

  try {
    await strapi.plugin("email").service("email").send({
      to: process.env.CONTACT_TO_EMAIL,

      from: process.env.SMTP_FROM,

      replyTo: email,

      subject: `New Wealth Bloomers Enquiry: ${subject}`,

      text: `
New contact enquiry received.

Name: ${fullName}
Email: ${email}
Phone: ${phone || "Not provided"}

Subject: ${subject}

Message:
${message}
      `,

      html: `
        <div style="font-family:Arial,sans-serif;max-width:650px;margin:auto;color:#172033;">

          <h2 style="color:#08085f;">
            New Contact Enquiry
          </h2>

          <p>
            A visitor has submitted the Wealth Bloomers contact form.
          </p>

          <table style="border-collapse:collapse;width:100%;">

            <tr>
              <td style="padding:10px;border:1px solid #ddd;">
                <strong>Name</strong>
              </td>
              <td style="padding:10px;border:1px solid #ddd;">
                ${safeName}
              </td>
            </tr>

            <tr>
              <td style="padding:10px;border:1px solid #ddd;">
                <strong>Email</strong>
              </td>
              <td style="padding:10px;border:1px solid #ddd;">
                ${safeEmail}
              </td>
            </tr>

            <tr>
              <td style="padding:10px;border:1px solid #ddd;">
                <strong>Phone</strong>
              </td>
              <td style="padding:10px;border:1px solid #ddd;">
                ${safePhone}
              </td>
            </tr>

            <tr>
              <td style="padding:10px;border:1px solid #ddd;">
                <strong>Subject</strong>
              </td>
              <td style="padding:10px;border:1px solid #ddd;">
                ${safeSubject}
              </td>
            </tr>

          </table>

          <h3>Message</h3>

          <p style="line-height:1.7;">
            ${safeMessage}
          </p>

          <hr />

          <p style="font-size:12px;color:#777;">
            This notification was sent by Wealth Bloomers.
          </p>

        </div>
      `,
    });

    strapi.log.info(
      `Contact notification email sent successfully for ${email}`
    );

  } catch (error) {
    strapi.log.error(
      "Contact notification email failed:",
      error
    );
  }
};

module.exports = {
  async submit(ctx) {
    try {
      const body = ctx.request.body?.data || ctx.request.body || {};

      const {
        fullName,
        email,
        phone,
        subject,
        message,
        website,
      } = body;

      // Honeypot protection
      if (website) {
        return ctx.badRequest("Invalid submission.");
      }

      // Required fields
      if (!fullName || !email || !subject || !message) {
        return ctx.badRequest(
          "Please complete all required fields."
        );
      }

      // Clean values
      const cleanName = String(fullName).trim();
      const cleanEmail = String(email).trim().toLowerCase();
      const cleanPhone = String(phone || "").trim();
      const cleanSubject = String(subject).trim();
      const cleanMessage = String(message).trim();

      // Validation
      if (cleanName.length < 2 || cleanName.length > 100) {
        return ctx.badRequest("Invalid name.");
      }

      if (
        cleanEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
      ) {
        return ctx.badRequest("Invalid email address.");
      }

      if (
        cleanSubject.length < 3 ||
        cleanSubject.length > 150
      ) {
        return ctx.badRequest("Invalid subject.");
      }

      if (
        cleanMessage.length < 10 ||
        cleanMessage.length > 5000
      ) {
        return ctx.badRequest("Invalid message.");
      }

      if (cleanPhone.length > 30) {
        return ctx.badRequest("Invalid phone number.");
      }

      // 1. Save enquiry first
      const enquiry = await strapi.documents(CONTACT_UID).create({
        data: {
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone || null,
          subject: cleanSubject,
          message: cleanMessage,
          status: "New",
        },
      });

      // 2. Return response immediately
      ctx.status = 201;

      ctx.body = {
        success: true,
        message:
          "Thank you! Your enquiry has been submitted successfully. Our team will contact you soon.",

        data: {
          documentId: enquiry.documentId,
          emailNotification: "processing",
        },
      };

      // 3. Process email after sending the HTTP response
      setImmediate(() => {
        sendContactNotification({
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          subject: cleanSubject,
          message: cleanMessage,
        });
      });

    } catch (error) {
      strapi.log.error(
        "Contact form submission failed:",
        error
      );

      return ctx.internalServerError(
        "Unable to submit your message. Please try again."
      );
    }
  },
};
