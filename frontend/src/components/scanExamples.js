export const SCAN_EXAMPLES = {
  email: {
    label: 'Email',
    preview: 'Your account will be suspended in 24 hours. Click here to verify…',
    fields: {
      // EmailForm joins these into one "Message Content" box ("Subject: ..." on the first line)
      subject: 'Urgent: verify your account',
      body: 'Your account will be suspended in 24 hours. Click here to verify your details and avoid losing access.',
      sender: 'security@example.com',
      receivedAt: '',
    },
  },
  sms: {
    label: 'SMS',
    preview: 'Your package is waiting. Pay a small fee to arrange delivery…',
    fields: {
      message: 'Your package is waiting. Pay a small delivery fee now: https://example.com/parcel',
      sender: '+84 92 555 0199',
      receivedAt: '',
    },
  },
  malware: {
    label: 'File',
    preview: 'Example PE feature data (JSON)',
    fileName: 'example-pe-features.json',
    fileContent: JSON.stringify({
      features: {
        GetProcAddress: 1,
        ExitProcess: 1,
      },
    }),
    fields: {
      sender: '',
      receivedAt: '',
    },
  },
};
