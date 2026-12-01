import JSZip from 'jszip';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';

export interface ExtractionResult {
  text: string;
  sourceType: 'pdf' | 'docx' | 'pptx' | 'text';
  unitCount: number;
  warning: string | null;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec: string) =>
      String.fromCharCode(Number(dec))
    );
}

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export async function extractMaterialFromBuffer(
  buffer: Buffer,
  fileName: string
): Promise<ExtractionResult> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.pdf')) {
    const result = await extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    const text = cleanExtractedText(result.text || '');
    const warning =
      text.length < 80
        ? 'Dokumen PDF memiliki sangat sedikit teks yang dapat dibaca (kemungkinan berupa hasil scan/gambar). Tambahkan teks materi secara manual jika perlu.'
        : null;
    return {
      text,
      sourceType: 'pdf',
      unitCount: result.totalPages || 1,
      warning,
    };
  }

  if (lower.endsWith('.docx')) {
    const result = await mammoth.extractRawText({ buffer });
    const text = cleanExtractedText(result.value || '');
    const warning =
      text.length < 80
        ? 'Dokumen DOCX hampir kosong atau hanya berisi gambar.'
        : null;
    return {
      text,
      sourceType: 'docx',
      unitCount: 1,
      warning,
    };
  }

  if (lower.endsWith('.pptx')) {
    const zip = await JSZip.loadAsync(buffer);
    const slidePaths = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const numA = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
        const numB = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
        return numA - numB;
      });

    if (slidePaths.length === 0) {
      throw new Error('File PPTX tidak memiliki slide yang valid.');
    }

    const slideTexts: string[] = [];
    for (let i = 0; i < slidePaths.length; i++) {
      const xml = await zip.files[slidePaths[i]].async('string');
      const runs = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map(
        (m) => decodeXmlEntities(m[1])
      );
      const joined = cleanExtractedText(runs.join(' '));
      if (joined) {
        slideTexts.push(`Slide ${i + 1}:\n${joined}`);
      }
    }

    const text = cleanExtractedText(slideTexts.join('\n\n'));
    const warning =
      text.length < 80
        ? 'Presentasi PPTX memiliki sedikit teks (mungkin didominasi gambar/diagram).'
        : null;

    return {
      text,
      sourceType: 'pptx',
      unitCount: slidePaths.length,
      warning,
    };
  }

  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    const text = cleanExtractedText(buffer.toString('utf8'));
    return {
      text,
      sourceType: 'text',
      unitCount: 1,
      warning:
        text.length < 80
          ? 'Teks materi terlalu singkat untuk menghasilkan banyak pertanyaan.'
          : null,
    };
  }

  throw new Error(
    'Format file tidak didukung. Gunakan PDF, DOCX, PPTX, atau TXT.'
  );
}
