import { GoogleGenAI, Type } from '@google/genai';
import type { Difficulty } from '../src/types/game.ts';

export interface GenerateQuizInput {
  materialText: string;
  subjectName: string;
  title: string;
  difficulty: Difficulty;
  questionCount: number;
}

export interface GeneratedQuizQuestion {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  difficulty: Difficulty;
  explanation: string;
}

export interface GenerateQuizResponse {
  sufficient: boolean;
  feedback: string;
  questions: GeneratedQuizQuestion[];
}

export async function generateQuizFromMaterial(
  input: GenerateQuizInput
): Promise<GenerateQuizResponse> {
  const cleanedText = input.materialText.trim();
  const safeCount = Math.max(1, Math.min(20, Math.round(input.questionCount || 5)));

  if (cleanedText.length < 100) {
    return {
      sufficient: false,
      feedback:
        'Materi terlalu singkat atau belum berisi informasi yang cukup (minimal sekitar 100 karakter penjelasan materi). Mohon lengkapi teks materi agar AI dapat membuat soal yang akurat.',
      questions: [],
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi pada environment server.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const truncatedMaterial = cleanedText.slice(0, 24000);

  const systemInstruction = [
    'Anda adalah asisten perancang evaluasi pendidikan berbahasa Indonesia untuk platform game kuis sepak bola PIKIRGOAL.',
    'TUGAS KETAT:',
    '1. Analisis isi materi pembelajaran yang diberikan secara cermat.',
    '2. HANYA buat pertanyaan pilihan ganda yang fakta dan jawabannya BENAR-BENAR DIDUKUNG secara eksplisit oleh isi teks materi tersebut.',
    '3. DILARANG KERAS mengarang fakta di luar materi atau menggunakan pengetahuan luar yang tidak tertulis pada materi.',
    '4. Jika materi tidak jelas, terlalu abstrak, hanya berisi judul/daftar kata tanpa penjelasan, atau tidak cukup untuk membuat pertanyaan berkualitas sesuai permintaan, tetapkan sufficient = false, jelaskan kekurangannya di field feedback dalam bahasa Indonesia yang sopan dan jelas, serta kembalikan array questions kosong.',
    '5. Jika materi memadai, tetapkan sufficient = true, buat tepat jumlah pertanyaan yang diminta (atau sebanyak yang benar-benar dapat didukung materi jika informasi terbatas dan sebutkan di feedback), dengan 4 pilihan jawaban (options panjang 4), 1 kunci jawaban valid (correctIndex 0-3), dan penjelasan ringkas yang merujuk isi materi.',
  ].join('\n');

  const prompt = [
    `Judul Materi: ${input.title || 'Materi Pembelajaran'}`,
    `Mata Pelajaran: ${input.subjectName || 'Umum'}`,
    `Tingkat Kesulitan Target: ${input.difficulty}`,
    `Jumlah Soal Diminta: ${safeCount}`,
    '',
    '=== TEKS MATERI SUMBER ===',
    truncatedMaterial,
    '=== AKHIR TEKS MATERI ===',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sufficient: {
            type: Type.BOOLEAN,
            description:
              'True jika materi cukup jelas dan informatif untuk membuat soal yang akurat; false jika materi tidak cukup atau tidak jelas.',
          },
          feedback: {
            type: Type.STRING,
            description:
              'Penjelasan ringkas status analisis materi bagi guru (wajib diisi, terutama alasan jika sufficient=false).',
          },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                prompt: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                correctIndex: { type: Type.INTEGER },
                difficulty: {
                  type: Type.STRING,
                  enum: ['mudah', 'sedang', 'sulit'],
                },
                explanation: { type: Type.STRING },
              },
              required: [
                'prompt',
                'options',
                'correctIndex',
                'difficulty',
                'explanation',
              ],
            },
          },
        },
        required: ['sufficient', 'feedback', 'questions'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Respons AI kosong. Silakan coba lagi.');
  }

  const parsed = JSON.parse(rawText) as {
    sufficient?: boolean;
    feedback?: string;
    questions?: Array<{
      prompt?: string;
      options?: string[];
      correctIndex?: number;
      difficulty?: Difficulty;
      explanation?: string;
    }>;
  };

  if (!parsed.sufficient) {
    return {
      sufficient: false,
      feedback:
        parsed.feedback ||
        'Materi kurang jelas atau tidak memuat fakta yang cukup untuk disusun menjadi soal kuis.',
      questions: [],
    };
  }

  const validQuestions: GeneratedQuizQuestion[] = [];
  for (const item of parsed.questions || []) {
    if (
      typeof item.prompt === 'string' &&
      item.prompt.trim().length >= 5 &&
      Array.isArray(item.options) &&
      item.options.length === 4 &&
      item.options.every((opt) => typeof opt === 'string' && opt.trim().length > 0) &&
      typeof item.correctIndex === 'number' &&
      item.correctIndex >= 0 &&
      item.correctIndex <= 3 &&
      typeof item.explanation === 'string' &&
      item.explanation.trim().length > 0
    ) {
      const diff: Difficulty =
        item.difficulty === 'mudah' ||
        item.difficulty === 'sedang' ||
        item.difficulty === 'sulit'
          ? item.difficulty
          : input.difficulty;

      validQuestions.push({
        prompt: item.prompt.trim().slice(0, 580),
        options: [
          item.options[0].trim().slice(0, 220),
          item.options[1].trim().slice(0, 220),
          item.options[2].trim().slice(0, 220),
          item.options[3].trim().slice(0, 220),
        ],
        correctIndex: item.correctIndex as 0 | 1 | 2 | 3,
        difficulty: diff,
        explanation: item.explanation.trim().slice(0, 580),
      });
    }
  }

  if (validQuestions.length === 0) {
    return {
      sufficient: false,
      feedback:
        parsed.feedback ||
        'Tidak ada soal valid yang dapat dihasilkan dari materi tersebut. Pastikan materi berisi fakta atau konsep yang jelas.',
      questions: [],
    };
  }

  return {
    sufficient: true,
    feedback:
      parsed.feedback ||
      `Berhasil menyusun ${validQuestions.length} pertanyaan berdasarkan isi materi.`,
    questions: validQuestions.slice(0, safeCount),
  };
}
