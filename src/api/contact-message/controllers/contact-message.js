"use strict";

const CONTACT_UID = "api::contact-message.contact-message";

/**
 * Escape HTML characters to prevent HTML injection in notification emails.
 * @param {string} value
 * @returns {string}
 */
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

module.exports = {
  /**
   * Submit a contact enquiry.
   * @param {import("koa").Context} ctx
   */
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

      // 1. Honeypot spam protection
      if (website) {
        return ctx.badRequest("Invalid submission.");
      }

      // 2. Validate required fields
      if (
        !fullName ||
        !email ||
        !subject ||
        !message
      ) {
        return ctx.badRequest(
          "Please complete all required fields."
        );
      }

      // 3. Clean input values
      const cleanName = String(fullName).trim();
      const cleanEmail = String(email).trim().toLowerCase();
      const cleanSubject = String(subject).trim();
      const cleanMessage = String(message).trim();
      const cleanPhone = String(phone || "").trim();

      // 4. Validate name
      if (
        cleanName.length < 2 ||
        cleanName.length > 100
      ) {
        return ctx.badRequest(
          "Name must contain between 2 and 100 characters."
        );
      }

      // 5. Validate email
      if (
        cleanEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
      ) {
        return ctx.badRequest(
          "Please enter a valid email address."
        );
      }

      // 6. Validate subject
      if (
        cleanSubject.length < 3 ||
        cleanSubject.length > 150
      ) {
        return ctx.badRequest(
          "Subject must contain between 3 and 150 characters."
        );
      }

      // 7. Validate message
      if (
        cleanMessage.length < 10 ||
        cleanMessage.length > 5000
      ) {
        return ctx.badRequest(
          "Message must contain between 10 and 5000 characters."
        );
      }

      // 8. Validate phone
      if (cleanPhone.length > 30) {
        return ctx.badRequest(
          "Phone number is too long."
        );
      }

      // 9. Save enquiry in Strapi 5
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

      // 10. Prepare safe email content
      const safeName = escapeHtml(cleanName);
      const safeEmail = escapeHtml(cleanEmail);
      const safePhone = escapeHtml(cleanPhone || "Not provided");
      const safeSubject = escapeHtml(cleanSubject);
      const safeMessage = escapeHtml(cleanMessage).replace(
        /\r?\n/g,
        "<br>"
      );

      // 11. Send notification email
      let emailSent = false;

      try {
        await strapi.plugin("email").service("email").send({
          to:
            process.env.CONTACT_TO_EMAIL ||
            "contact@wblommers.com",

          subject: `New Wealth Bloomers enquiry: ${cleanSubject}`,

          replyTo: cleanEmail,

          text: `
New contact enquiry received.

Name: ${cleanName}
Email: ${cleanEmail}
Phone: ${cleanPhone || "Not provided"}

Subject: ${cleanSubject}

Message:
${cleanMessage}
          `,

          html: `
            <div style="font-family:Arial,sans-serif;max-width:650px;margin:auto;color:#172033;">
              <h2 style="color:#08085f;">New Contact Enquiry</h2>

              <p>A visitor has submitted the Wealth Bloomers contact form.</p>

              <table style="border-collapse:collapse;width:100%;">
                <tr>
                  <td style="padding:10px;border:1px solid #ddd;"><strong>Name</strong></td>
                  <td style="padding:10px;border:1px solid #ddd;">${safeName}</td>
                </tr>
                <tr>
                  <td style="padding:10px;border:1px solid #ddd;"><strong>Email</strong></td>
                  <td style="padding:10px;border:1px solid #ddd;">${safeEmail}</td>
                </tr>
                <tr>
                  <td style="padding:10px;border:1px solid #ddd;"><strong>Phone</strong></td>
                  <td style="padding:10px;border:1px solid #ddd;">${safePhone}</td>
                </tr>
                <tr>
                  <td style="padding:10px;border:1px solid #ddd;"><strong>Subject</strong></td>
                  <td style="padding:10px;border:1px solid #ddd;">${safeSubject}</td>
                </tr>
              </table>

              <h3>Message</h3>
              <p style="line-height:1.7;">${safeMessage}</p>

              <hr />

              <p style="font-size:12px;color:#777;">
                This notification was sent by the Wealth Bloomers website.
              </p>
            </div>
          `,
        });

        emailSent = true;
      } catch (emailError) {
        // The enquiry remains saved even if email sending fails.
        strapi.log.error(
          "Contact enquiry saved, but notification email failed:",
          emailError
        );
      }

      // 12. Return response to frontend
      ctx.status = 201;

      ctx.body = {
        success: true,

        message: emailSent
          ? "Thank you! Your message has been submitted successfully."
          : "Your message was received, but the email notification could not be sent. Our team can still view your enquiry.",

        data: {
          documentId: enquiry.documentId,
          emailSent,
        },
      };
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
