import webpush from 'web-push';

const keys = webpush.generateVAPIDKeys();
console.log('Tambahkan nilai berikut ke Backend/.env:');
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log('VAPID_SUBJECT=mailto:alamat-email-admin-anda');
