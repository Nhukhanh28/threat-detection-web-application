export const SCAN_EXAMPLES = {
  email: {
    label: 'Email',
    preview: 'Your account will be suspended. Click to verify your details…',
    fields: {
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
