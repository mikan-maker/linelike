import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractDownloadDirectUrl,
  inferMediaKindFromFilenameOrUrl,
  isAllowedFilenowDirectUrl,
  isAllowedKukuPageUrl,
  isAllowedKukuUploadServerUrl,
  isPrivateOrLocalHostname,
  parseKukuCookies,
  resolveKukuRouteAction,
  resolveSafeKukuRedirectUrl,
  sanitizeUploadFilename,
  validateUploadSize,
} from './kukuMediaServer';

test('resolveKukuRouteAction maps ticket, resolve, and health routes', () => {
  assert.equal(resolveKukuRouteAction('/api/media/kuku-ticket'), 'ticket');
  assert.equal(resolveKukuRouteAction('/.netlify/functions/kuku-media/kuku-resolve'), 'resolve');
  assert.equal(resolveKukuRouteAction('/api/media/health'), 'health');
  assert.equal(resolveKukuRouteAction('/api/media', 'ticket'), 'ticket');
  assert.equal(resolveKukuRouteAction('/api/media/unknown'), 'unknown');
});

test('SSRF hostname and kuku URL allowlists block localhost, private IPs, and non-kuku origins', () => {
  assert.equal(isPrivateOrLocalHostname('localhost'), true);
  assert.equal(isPrivateOrLocalHostname('127.0.0.1'), true);
  assert.equal(isPrivateOrLocalHostname('169.254.169.254'), true);
  assert.equal(isPrivateOrLocalHostname('10.0.0.8'), true);
  assert.equal(isPrivateOrLocalHostname('192.168.1.5'), true);
  assert.equal(isPrivateOrLocalHostname('sv101.filenowsv.com'), false);

  assert.equal(isAllowedKukuPageUrl('https://d.kuku.lu/abc123XYZ'), true);
  assert.equal(isAllowedKukuPageUrl('http://d.kuku.lu/abc123XYZ'), false);
  assert.equal(isAllowedKukuPageUrl('https://evil.example/abc123XYZ'), false);
  assert.equal(isAllowedKukuPageUrl('https://d.kuku.lu/../../../etc/passwd'), false);

  assert.equal(
    isAllowedFilenowDirectUrl('https://sv12.filenowsv.com/files/abc123/movie.mp4'),
    true
  );
  assert.equal(
    isAllowedFilenowDirectUrl('https://evil.com/files/abc123/movie.mp4'),
    false
  );
  assert.equal(
    isAllowedFilenowDirectUrl('https://sv12.filenowsv.com/other/movie.mp4'),
    false
  );

  assert.equal(
    isAllowedKukuUploadServerUrl('https://up2.filenowsv.com/upload.php'),
    true
  );
  assert.equal(isAllowedKukuUploadServerUrl('https://d.kuku.lu/upload'), true);
  assert.equal(isAllowedKukuUploadServerUrl('http://127.0.0.1:8080/upload'), false);
});

test('extractDownloadDirectUrl safely extracts filenowsv direct media link', () => {
  const html = `
    <script>
      function go() {
        downloadDirect("https://sv45.filenowsv.com/files/f998877/sample_video.mp4");
      }
    </script>
  `;
  assert.equal(
    extractDownloadDirectUrl(html),
    'https://sv45.filenowsv.com/files/f998877/sample_video.mp4'
  );
  assert.equal(
    extractDownloadDirectUrl(
      '<video src="https://tdc1-d.filenowsv.com/files/abc123/photo.jpg?dl=1&amp;v=2"></video>'
    ),
    'https://tdc1-d.filenowsv.com/files/abc123/photo.jpg?dl=1&v=2'
  );
  assert.equal(
    extractDownloadDirectUrl('downloadDirect("https://attacker.tld/files/x.mp4")'),
    null
  );
});

test('resolveSafeKukuRedirectUrl permits only HTTPS d.kuku.lu / filenowsv.com targets', () => {
  assert.equal(
    resolveSafeKukuRedirectUrl('https://d.kuku.lu/abc1234', '/xyz9876'),
    'https://d.kuku.lu/xyz9876'
  );
  assert.equal(
    resolveSafeKukuRedirectUrl(
      'https://d.kuku.lu/abc1234',
      'https://sv3.filenowsv.com/files/1/clip.mp4'
    ),
    'https://sv3.filenowsv.com/files/1/clip.mp4'
  );
  assert.equal(
    resolveSafeKukuRedirectUrl('https://d.kuku.lu/abc1234', 'http://d.kuku.lu/abc1234'),
    null
  );
  assert.equal(
    resolveSafeKukuRedirectUrl('https://d.kuku.lu/abc1234', 'https://127.0.0.1/secret'),
    null
  );
  assert.equal(
    resolveSafeKukuRedirectUrl('https://d.kuku.lu/abc1234', 'https://evil.example/phish'),
    null
  );
});

test('cookie, filename, size, and media kind helpers work predictably', () => {
  const cookieHeader = parseKukuCookies([
    'PHPSESSID=xyz123; Path=/; HttpOnly',
    'AWSALB=abc; Expires=Wed, 21 Oct 2030 07:28:00 GMT',
  ]);
  assert.equal(cookieHeader, 'PHPSESSID=xyz123; AWSALB=abc');

  assert.equal(sanitizeUploadFilename('../../bad/clip?.mp4'), '.._.._bad_clip_.mp4');
  assert.equal(validateUploadSize(1024), 1024);
  assert.equal(validateUploadSize(0), null);
  assert.equal(validateUploadSize(200 * 1024 * 1024), null);
  assert.equal(inferMediaKindFromFilenameOrUrl('https://sv1.filenowsv.com/files/1/clip.MP4?dl=1'), 'video');
  assert.equal(inferMediaKindFromFilenameOrUrl('photo.webp'), 'image');
  assert.equal(inferMediaKindFromFilenameOrUrl('archive.zip'), 'unknown');
});
