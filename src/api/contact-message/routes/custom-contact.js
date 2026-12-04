"use strict";

module.exports = {
  routes: [
    {
      method: "POST",
      path: "/contact",
      handler: "api::contact-message.contact-message.submit",
      config: {
        auth: false,
      },
    },
  ],
};