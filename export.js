import { getApplications } from './storage.js';
import { buildXlsx } from './xlsx.js';
import { toISODate, formatDate, showToast } from './utils.js';

document.getElementById('download').addEventListener('click', async () => {
  try {
    const apps = await getApplications();
    if (!apps.length) return showToast('No applications to download yet');
    const today = toISODate();
    const blob = new Blob(buildXlsx(apps, formatDate(today)), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `apply-pilot-${today}.xlsx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    showToast('Sheet downloaded');
  } catch (error) {
    console.error(error);
    showToast('Could not create the sheet. Please try again.');
  }
});
