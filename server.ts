import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { Resend } from 'resend';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;
  
  app.use(express.json());

  const resendKey = process.env.RESEND_API_KEY;
  const resend = resendKey ? new Resend(resendKey) : null;

  // API Routes
  app.post('/api/send-confirmation', async (req, res) => {
    const { email, name, serviceName, date, time } = req.body;

    if (!email || !name) {
      return res.status(400).json({ error: { name: 'validation_error', message: 'Missing required fields' } });
    }

    if (!resend) {
      console.warn('RESEND_API_KEY is not set. Email not sent.');
      return res.status(200).json({ success: true, message: 'Simulation: Email sent (No API Key)' });
    }

    try {
      const { data, error } = await resend.emails.send({
        from: 'onboarding@resend.dev',
        to: email, 
        subject: `Confirmación de Cita: ${serviceName}`,
        html: `
          <div style="font-family: serif; background-color: #F9F8F3; padding: 20px; color: #121212;">
            <div style="max-width: 600px; margin: 0 auto; background: white; padding: 40px; border: 1px solid #C5A059;">
              <h1 style="color: #121212; font-style: italic;">Aura Studio</h1>
              <p>Hola <strong>${name}</strong>,</p>
              <p>Tu cita ha sido confirmada con éxito.</p>
              
              <div style="margin: 20px 0; padding: 15px; background: #F9F8F3; border-left: 4px solid #C5A059;">
                <p style="margin: 5px 0;"><strong>Tratamiento:</strong> ${serviceName}</p>
                <p style="margin: 5px 0;"><strong>Fecha:</strong> ${date}</p>
                <p style="margin: 5px 0;"><strong>Hora:</strong> ${time}</p>
              </div>
              
              <p>📍 Calle Velázquez 12, Madrid</p>
              <p style="font-size: 10px; color: #999; margin-top: 30px;">*Nota: Con el dominio de prueba de Resend, solo puedes recibir correos en tu dirección verificada.</p>
            </div>
          </div>
        `,
      });

      if (error) {
        console.error('Resend Validation Error Detail:', JSON.stringify(error, null, 2));
        return res.status(400).json({ error });
      }

      res.status(200).json({ data });
    } catch (err) {
      console.error('Server Internal Error:', err);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  app.post('/api/send-cancellation', async (req, res) => {
    const { email, name, serviceName, date, time } = req.body;

    if (!email || !name) {
      return res.status(400).json({ error: { name: 'validation_error', message: 'Missing required fields' } });
    }

    if (!resend) {
      console.warn('RESEND_API_KEY is not set. Email not sent.');
      return res.status(200).json({ success: true, message: 'Simulation: Cancellation Email sent (No API Key)' });
    }

    try {
      const { data, error } = await resend.emails.send({
        from: 'onboarding@resend.dev',
        to: email,
        subject: `Cita Cancelada: ${serviceName}`,
        html: `
          <div style="font-family: serif; background-color: #F9F8F3; padding: 20px; color: #121212;">
            <div style="max-width: 600px; margin: 0 auto; background: white; padding: 40px; border: 1px solid #121212;">
              <h1 style="color: #121212; font-style: italic;">Aura Studio</h1>
              <p>Hola <strong>${name}</strong>,</p>
              <p>Lamentamos informarte que tu cita ha sido <strong>cancelada</strong>.</p>
              
              <div style="margin: 20px 0; padding: 15px; background: #FFF5F5; border-left: 4px solid #FF0000; color: #721c24;">
                <p style="margin: 5px 0;"><strong>Tratamiento:</strong> ${serviceName}</p>
                <p style="margin: 5px 0;"><strong>Fecha:</strong> ${date}</p>
                <p style="margin: 5px 0;"><strong>Hora:</strong> ${time}</p>
              </div>
              
              <p>Si crees que esto es un error o deseas reprogramar, por favor contáctanos vía WhatsApp.</p>
              
              <p>📍 Calle Velázquez 12, Madrid</p>
              <p style="font-size: 10px; color: #999; margin-top: 30px;">*Nota: Con el dominio de prueba de Resend, solo puedes recibir correos en tu dirección verificada.</p>
            </div>
          </div>
        `,
      });

      if (error) {
        console.error('Resend Cancellation Error Detail:', JSON.stringify(error, null, 2));
        return res.status(400).json({ error });
      }

      res.status(200).json({ data });
    } catch (err) {
      console.error('Server Internal Error:', err);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  app.post('/api/send-reschedule', async (req, res) => {
    const { email, name, serviceName, oldDate, oldTime, newDate, newTime } = req.body;

    if (!email || !name) {
      return res.status(400).json({ error: { name: 'validation_error', message: 'Missing required fields' } });
    }

    if (!resend) {
      console.warn('RESEND_API_KEY is not set. Email not sent.');
      return res.status(200).json({ success: true, message: 'Simulation: Reschedule Email sent (No API Key)' });
    }

    try {
      const { data, error } = await resend.emails.send({
        from: 'onboarding@resend.dev',
        to: email,
        subject: `Cita Reprogramada: ${serviceName}`,
        html: `
          <div style="font-family: serif; background-color: #F9F8F3; padding: 20px; color: #121212;">
            <div style="max-width: 600px; margin: 0 auto; background: white; padding: 40px; border: 1px solid #C5A059;">
              <h1 style="color: #121212; font-style: italic;">Aura Studio</h1>
              <p>Hola <strong>${name}</strong>,</p>
              <p>Tu cita ha sido <strong>reprogramada</strong>. Aquí tienes los nuevos detalles:</p>
              
              <div style="margin: 20px 0; padding: 15px; background: #F9F8F3; border-left: 4px solid #C5A059;">
                <p style="margin: 5px 0; color: #666; text-decoration: line-through;">Anterior: ${oldDate} a las ${oldTime}</p>
                <p style="margin: 5px 0;"><strong>Nueva Fecha:</strong> ${newDate}</p>
                <p style="margin: 5px 0;"><strong>Nueva Hora:</strong> ${newTime}</p>
                <p style="margin: 5px 0;"><strong>Tratamiento:</strong> ${serviceName}</p>
              </div>
              
              <p>📍 Calle Velázquez 12, Madrid</p>
              <p style="font-size: 10px; color: #999; margin-top: 30px;">*Nota: Con el dominio de prueba de Resend, solo puedes recibir correos en tu dirección verificada.</p>
            </div>
          </div>
        `,
      });

      if (error) {
        console.error('Resend Reschedule Error Detail:', JSON.stringify(error, null, 2));
        return res.status(400).json({ error });
      }

      res.status(200).json({ data });
    } catch (err) {
      console.error('Server Internal Error:', err);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer();
