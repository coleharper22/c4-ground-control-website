// Job applications from /careers ("Work With Us").
// Each application becomes a Housecall Pro customer tagged "Candidate" with notifications OFF
// (so applicants never get customer texts or emails), plus the role tag, same as hiring candidates added by hand.
// The HCP key comes from the Vercel environment variable HCP_API_KEY - it is never written in this file.
const https = require('https');
// Vercel variable was saved as HCPAPIKEY (underscores dropped) - accept either name.
const HCP_KEY = process.env.HCP_API_KEY || process.env.HCPAPIKEY;

function hcp(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = https.request({
      hostname: 'api.housecallpro.com', path, method: 'POST',
      headers: {
        Authorization: `Token ${HCP_KEY}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      },
    }, (res) => {
      let out = '';
      res.on('data', (c) => (out += c));
      res.on('end', () => (res.statusCode >= 200 && res.statusCode < 300)
        ? resolve(out ? JSON.parse(out) : {})
        : reject(new Error(`HCP ${res.statusCode}: ${out.slice(0, 300)}`)));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

const clean = (v, n = 200) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });
  try {
    const b = req.body || {};
    if (clean(b.company_website)) return res.status(200).json({ success: true }); // spam bot filled the hidden field
    const name = clean(b.name, 80), phone = clean(b.phone, 30), city = clean(b.city, 60);
    const role = clean(b.role, 60), experience = clean(b.experience, 40);
    if (!name || !phone || !city || !role || !experience) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }
    if (!HCP_KEY) {
      console.error('apply: HCP_API_KEY is not set in Vercel');
      return res.status(500).json({ success: false, error: 'Not configured' });
    }
    const yes = (k) => (b[k] === true || b[k] === 'yes' ? 'yes' : 'no');
    const notes = [
      `JOB APPLICATION - website /careers - ${new Date().toISOString().slice(0, 10)}`,
      `Role: ${role}`,
      `Experience: ${experience}`,
      `City: ${city}`,
      `Driver's license: ${yes('license')} | Reliable ride: ${yes('transport')} | Irrigation exp: ${yes('irrigation')} | Runs skid steer/trencher: ${yes('equipment')}`,
      `Can start: ${clean(b.start, 40) || 'not given'}`,
      `About them: ${clean(b.message, 1500) || '-'}`,
    ].join('\n');
    const [first, ...rest] = name.split(/\s+/);
    await hcp('/customers', {
      first_name: first,
      last_name: rest.join(' ') || '(applicant)',
      email: clean(b.email, 120) || undefined,
      mobile_number: phone,
      notifications_enabled: false,
      lead_source: 'Website - Careers',
      tags: ['Candidate', 'Website applicant', role],
      notes,
    });
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('apply error:', err.message);
    return res.status(500).json({ success: false, error: 'Could not save application' });
  }
};
