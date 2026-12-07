import nodemailer from 'nodemailer';

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user, pass },
  });
}

export async function sendMail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<boolean> {
  const transporter = getTransporter();
  if (!transporter || !params.to) return false;
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'Memon Phones <orders@memonphones.pk>',
      to: params.to,
      subject: params.subject,
      html: params.html,
    });
    return true;
  } catch (err) {
    console.warn('[Mailer] Failed to send email:', (err as Error).message);
    return false;
  }
}

export async function sendOrderConfirmationEmail(order: any): Promise<void> {
  if (!order?.customerEmail) return;
  const itemRows = (order.items || [])
    .map(
      (i: any) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #eee">${i.title}${
          i.variantLabel ? ` (${i.variantLabel})` : ''
        }</td><td style="padding:8px;border-bottom:1px solid #eee">${i.qty}</td><td style="padding:8px;border-bottom:1px solid #eee">PKR ${Number(
          i.price * i.qty
        ).toLocaleString()}</td></tr>`
    )
    .join('');

  await sendMail({
    to: order.customerEmail,
    subject: `Order Confirmed ${order.orderId} – Memon Phones`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111713">
        <h2 style="color:#16A34A">Thank you for shopping with Memon Phones</h2>
        <p>Your order <strong>${order.orderId}</strong> has been received and is currently <strong>${order.status}</strong>.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <thead><tr style="background:#ECFDF3"><th align="left" style="padding:8px">Device</th><th align="left" style="padding:8px">Qty</th><th align="left" style="padding:8px">Subtotal</th></tr></thead>
          <tbody>${itemRows}</tbody>
        </table>
        <p><strong>Total: PKR ${Number(order.total).toLocaleString()}</strong> (${order.paymentMethod})</p>
        <p>Delivery to: ${order.address}, ${order.city}</p>
      </div>
    `,
  });

  const adminEmail = process.env.ADMIN_EMAIL;
  if (adminEmail) {
    await sendMail({
      to: adminEmail,
      subject: `New Order ${order.orderId} – PKR ${Number(order.total).toLocaleString()}`,
      html: `<p>New order <strong>${order.orderId}</strong> from ${order.customerName} (${order.customerPhone}). Total: PKR ${Number(order.total).toLocaleString()}.</p>`,
    });
  }
}
