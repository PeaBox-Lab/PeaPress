---
title: Contact
slug: /contact/
form:
  endpoint: https://formspree.io/f/your-form-id
  fields:
    - name: name
      label: Name
      required: true
    - name: email
      label: Email
      type: email
      required: true
    - name: message
      label: Message
      required: true
---

Have a question? Send us a message below.

> **Demo form:** this page posts to a placeholder Formspree endpoint (`your-form-id`). Replace `form.endpoint` in `src/contact.md` with your own form service to receive submissions.
