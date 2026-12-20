/**
 * @file soil-health-and-hst.ts
 * @description Mesin kalkulasi Skor Kesehatan Lahan Terpadu (0–100) serta
 * Kalender Tanam (Penghitung HST / Hari Setelah Tanam) & Jadwal Pemupukan.
 * Mematuhi aturan integritas hardware: tidak pernah memalsukan nilai jika
 * ESP32-S3 offline atau sensor belum terpasang.
 */

import {
  SoilDeviceConfig,
  SoilDeviceStatus,
  SoilTelemetryRecord,
} from "./types";

// ─── 1. Skor Kesehatan Lahan (0–100) ────────────────────────────────────────

export type HealthSubStatus =
  | "optimal"
  | "good"
  | "warning"
  | "critical"
  | "disconnected";

export interface SoilHealthSubScore {
  key: "ph" | "moisture" | "temperature" | "energy";
  label: string;
  score: number | null;
  valueLabel: string;
  targetLabel: string;
  status: HealthSubStatus;
  note: string;
}

export interface SoilHealthScoreSummary {
  available: boolean;
  overallScore: number | null;
  grade: "optimal" | "good" | "warning" | "critical" | "unavailable";
  gradeLabel: string;
  summaryAdvice: string;
  connectedSensorCount: number;
  subScores: SoilHealthSubScore[];
}

function scoreRangeParameter(
  val: number,
  min: number,
  max: number,
  penaltyPerUnit: number
): number {
  const safeMax = max > min ? max : min + 1;
  const mid = (min + safeMax) / 2;
  const halfSpan = (safeMax - min) / 2;

  if (val >= min && val <= safeMax) {
    // Di dalam rentang ideal: 90 poin di tepi batas, 100 poin di titik tengah
    const distRatio = halfSpan > 0 ? Math.abs(val - mid) / halfSpan : 0;
    return Math.round(100 - distRatio * 10);
  }

  const diff = val < min ? min - val : val - safeMax;
  return Math.max(0, Math.min(89, Math.round(88 - diff * penaltyPerUnit)));
}

function classifySubStatus(score: number | null): HealthSubStatus {
  if (score === null) return "disconnected";
  if (score >= 85) return "optimal";
  if (score >= 70) return "good";
  if (score >= 45) return "warning";
  return "critical";
}

/**
 * Menghitung Skor Kesehatan Lahan (0–100) murni dari sensor nyata yang sedang aktif.
 * Jika ESP32-S3 offline atau semua sensor tanah tidak terhubung, `overallScore` bernilai `null`.
 */
export function computeSoilHealthScore(params: {
  latest: SoilTelemetryRecord | null;
  deviceStatus: SoilDeviceStatus;
  config: SoilDeviceConfig;
}): SoilHealthScoreSummary {
  const { latest, deviceStatus, config } = params;
  const espOnline = deviceStatus.esp32_status === "online" && latest !== null;

  const phTargetLabel = `${config.ph_min_alarm.toFixed(1)} – ${config.ph_max_alarm.toFixed(1)} pH`;
  const moistTargetLabel = `${config.moisture_min_alarm.toFixed(0)}% – ${config.moisture_max_alarm.toFixed(0)}%`;
  const tempTargetLabel = `${config.temp_min_alarm.toFixed(0)}°C – ${config.temp_max_alarm.toFixed(0)}°C`;
  const series = config.battery_profile === "3S" ? 3 : 1;
  const battTargetLabel = `≥ ${config.battery_low_alarm.toFixed(1)} V (${config.battery_profile})`;

  if (!espOnline || !latest) {
    return {
      available: false,
      overallScore: null,
      grade: "unavailable",
      gradeLabel: "Menunggu Perangkat Online",
      summaryAdvice:
        "Skor kesehatan lahan dihitung otomatis secara real-time saat ESP32-S3 mengirim data sensor aktif.",
      connectedSensorCount: 0,
      subScores: [
        {
          key: "ph",
          label: "Keseimbangan pH Tanah",
          score: null,
          valueLabel: "Offline",
          targetLabel: phTargetLabel,
          status: "disconnected",
          note: "Menunggu telemetri ESP32-S3",
        },
        {
          key: "moisture",
          label: "Kelembapan Zona Akar",
          score: null,
          valueLabel: "Offline",
          targetLabel: moistTargetLabel,
          status: "disconnected",
          note: "Menunggu telemetri ESP32-S3",
        },
        {
          key: "temperature",
          label: "Suhu Tanah (DS18B20)",
          score: null,
          valueLabel: "Offline",
          targetLabel: tempTargetLabel,
          status: "disconnected",
          note: "Menunggu telemetri ESP32-S3",
        },
        {
          key: "energy",
          label: "Kesiapan Daya Baterai",
          score: null,
          valueLabel: "Not Available",
          targetLabel: battTargetLabel,
          status: "disconnected",
          note: "Menunggu telemetri INA226",
        },
      ],
    };
  }

  // 1. Sub-skor Soil pH (Bobot utama 38%)
  const phConnected =
    latest.soil_ph !== null &&
    latest.sensor_status?.ph !== "not_connected" &&
    latest.sensor_status?.ph !== "offline";
  const phScore =
    phConnected && latest.soil_ph !== null
      ? scoreRangeParameter(
          latest.soil_ph,
          config.ph_min_alarm,
          config.ph_max_alarm,
          36
        )
      : null;
  const phNote = !phConnected
    ? "Sensor pH belum terhubung"
    : latest.soil_ph! < config.ph_min_alarm
      ? "Tanah asam — perlu aplikasi Kapur Dolomit"
      : latest.soil_ph! > config.ph_max_alarm
        ? "Tanah basa — tambahkan kompos/asam humat"
        : "pH optimal untuk penyerapan unsur hara NPK";

  // 2. Sub-skor Soil Moisture (Bobot utama 37%)
  const moistConnected =
    config.dms_calibrated &&
    latest.soil_moisture !== null &&
    latest.sensor_status?.dms !== "not_connected" &&
    latest.sensor_status?.dms !== "offline";
  const moistScore =
    moistConnected && latest.soil_moisture !== null
      ? scoreRangeParameter(
          latest.soil_moisture,
          config.moisture_min_alarm,
          config.moisture_max_alarm,
          2.2
        )
      : null;
  const moistNote = !moistConnected
    ? latest.soil_dms_raw !== null
      ? `Mode Raw ADC (${latest.soil_dms_raw})`
      : "Sensor kelembapan belum terhubung"
    : latest.soil_moisture! < config.moisture_min_alarm
      ? "Tanah kering — butuh penyiraman terukur"
      : latest.soil_moisture! > config.moisture_max_alarm
        ? "Terlalu basah — cek drainase bedengan"
        : "Kelembapan zona perakaran ideal";

  // 3. Sub-skor Suhu Tanah DS18B20 (Bobot 25%)
  const tempConnected =
    latest.soil_temperature !== null &&
    latest.sensor_status?.temperature !== "not_connected" &&
    latest.sensor_status?.temperature !== "offline";
  const tempScore =
    tempConnected && latest.soil_temperature !== null
      ? scoreRangeParameter(
          latest.soil_temperature,
          config.temp_min_alarm,
          config.temp_max_alarm,
          6.5
        )
      : null;
  const tempNote = !tempConnected
    ? "Sensor suhu DS18B20 belum terhubung"
    : latest.soil_temperature! > config.temp_max_alarm
      ? "Suhu akar panas — gunakan mulsa peneduh"
      : latest.soil_temperature! < config.temp_min_alarm
        ? "Suhu tanah relatif dingin"
        : "Suhu perakaran nyaman bagi mikroba tanah";

  // 4. Sub-skor Kesiapan Energi (Informasi pendukung, tidak memalsukan jika INA226 belum ada)
  const battAvailable =
    latest.battery_voltage !== null && latest.battery_voltage !== undefined;
  const battScore = battAvailable
    ? latest.battery_voltage! >= config.battery_low_alarm + (0.8 * series) / 3
      ? 98
      : latest.battery_voltage! >= config.battery_low_alarm
        ? 80
        : Math.max(
            15,
            Math.round(
              70 - (config.battery_low_alarm - latest.battery_voltage!) * (135 / series)
            )
          )
    : null;

  const subScores: SoilHealthSubScore[] = [
    {
      key: "ph",
      label: "Keseimbangan pH Tanah",
      score: phScore,
      valueLabel:
        phConnected && latest.soil_ph !== null
          ? `${latest.soil_ph.toFixed(2)} pH`
          : "Not Connected",
      targetLabel: phTargetLabel,
      status: classifySubStatus(phScore),
      note: phNote,
    },
    {
      key: "moisture",
      label: "Kelembapan Zona Akar",
      score: moistScore,
      valueLabel:
        moistConnected && latest.soil_moisture !== null
          ? `${latest.soil_moisture.toFixed(1)}%`
          : latest.soil_dms_raw !== null
            ? `Raw ${latest.soil_dms_raw}`
            : "Not Connected",
      targetLabel: moistTargetLabel,
      status: classifySubStatus(moistScore),
      note: moistNote,
    },
    {
      key: "temperature",
      label: "Suhu Tanah (DS18B20)",
      score: tempScore,
      valueLabel:
        tempConnected && latest.soil_temperature !== null
          ? `${latest.soil_temperature.toFixed(1)} °C`
          : "Not Connected",
      targetLabel: tempTargetLabel,
      status: classifySubStatus(tempScore),
      note: tempNote,
    },
    {
      key: "energy",
      label: "Kesiapan Daya Stasiun",
      score: battScore,
      valueLabel: battAvailable
        ? `${latest.battery_voltage!.toFixed(2)} V`
        : "Not Available",
      targetLabel: battTargetLabel,
      status: classifySubStatus(battScore),
      note: battAvailable
        ? battScore! >= 80
          ? `Tegangan baterai ${config.battery_profile} di atas batas alarm`
          : "Tegangan baterai mulai rendah"
        : "Sensor INA226 baterai belum terpasang",
    },
  ];

  const weightedSoilParts: { score: number; weight: number }[] = [];
  if (phScore !== null) weightedSoilParts.push({ score: phScore, weight: 0.38 });
  if (moistScore !== null)
    weightedSoilParts.push({ score: moistScore, weight: 0.37 });
  if (tempScore !== null)
    weightedSoilParts.push({ score: tempScore, weight: 0.25 });

  if (weightedSoilParts.length === 0) {
    return {
      available: false,
      overallScore: null,
      grade: "unavailable",
      gradeLabel: "Sensor Tanah Belum Terpasang",
      summaryAdvice:
        "ESP32-S3 sudah online, namun belum ada sensor tanah aktif yang terdeteksi.",
      connectedSensorCount: 0,
      subScores,
    };
  }

  const totalWeight = weightedSoilParts.reduce((acc, p) => acc + p.weight, 0);
  const overallScore = Math.round(
    weightedSoilParts.reduce((acc, p) => acc + p.score * p.weight, 0) /
      totalWeight
  );

  let grade: SoilHealthScoreSummary["grade"] = "optimal";
  let gradeLabel = "Sangat Optimal";
  if (overallScore < 50) {
    grade = "critical";
    gradeLabel = "Kritis — Perlu Tindakan";
  } else if (overallScore < 72) {
    grade = "warning";
    gradeLabel = "Perlu Perhatian";
  } else if (overallScore < 86) {
    grade = "good";
    gradeLabel = "Kondisi Baik";
  }

  const issues: string[] = [];
  if (phScore !== null && phScore < 80) issues.push(phNote.toLowerCase());
  if (moistScore !== null && moistScore < 80)
    issues.push(moistNote.toLowerCase());
  if (tempScore !== null && tempScore < 80) issues.push(tempNote.toLowerCase());

  const summaryAdvice =
    issues.length > 0
      ? `Fokus perbaikan: ${issues.join("; ")}.`
      : `Kondisi tanah sangat mendukung pertumbuhan ${config.active_crop || "tanaman"} saat ini.`;

  return {
    available: true,
    overallScore,
    grade,
    gradeLabel,
    summaryAdvice,
    connectedSensorCount: weightedSoilParts.length,
    subScores,
  };
}

// ─── 2. Kalender Tanam (Penghitung HST) & Jadwal Pemupukan ──────────────────

export interface FertilizerMilestone {
  id: string;
  hstRangeLabel: string;
  triggerHst: number;
  title: string;
  dosage: string;
  purpose: string;
  state: "completed" | "current" | "upcoming";
}

export interface CropHstSummary {
  configured: boolean;
  plantingDate: string | null;
  cropName: string;
  hstDays: number | null;
  estimatedHarvestHst: number;
  progressPct: number;
  daysToHarvest: number | null;
  phaseBadge: string;
  phaseDescription: string;
  nextSchedule: {
    title: string;
    dueLabel: string;
    dosage: string;
  } | null;
  livePhWarning: string | null;
  milestones: FertilizerMilestone[];
}

function getHarvestCycleHst(cropName: string): {
  harvestHst: number;
  isLeafy: boolean;
  isPerennial: boolean;
} {
  const lower = cropName.toLowerCase();
  if (
    ["sawi", "pakcoy", "pokcoy", "bayam", "kangkung", "selada"].some((k) =>
      lower.includes(k)
    )
  ) {
    return { harvestHst: 32, isLeafy: true, isPerennial: false };
  }
  if (
    ["bawang merah", "timun", "mentimun", "melon", "semangka"].some((k) =>
      lower.includes(k)
    )
  ) {
    return { harvestHst: 65, isLeafy: false, isPerennial: false };
  }
  if (["jagung", "padi", "kentang", "bawang putih"].some((k) => lower.includes(k))) {
    return { harvestHst: 95, isLeafy: false, isPerennial: false };
  }
  if (
    ["durian", "alpukat", "anggur", "mangga", "jeruk", "sawit", "kopi"].some(
      (k) => lower.includes(k)
    )
  ) {
    return { harvestHst: 120, isLeafy: false, isPerennial: true };
  }
  // Default hortikultura buah (Cabai, Tomat, Terong, Umum)
  return { harvestHst: 85, isLeafy: false, isPerennial: false };
}

/**
 * Menghitung umur tanaman dalam HST (Hari Setelah Tanam), fase fisiologis,
 * dan jadwal pemupukan/perawatan berikutnya.
 */
export function computeCropHstSchedule(params: {
  plantingDate: string | null | undefined;
  activeCrop: string | undefined;
  latestPh: number | null;
  phMinAlarm: number;
  esp32Online: boolean;
}): CropHstSummary {
  const cropName = params.activeCrop?.trim() || "Tanaman Umum";
  const { harvestHst, isLeafy, isPerennial } = getHarvestCycleHst(cropName);

  const livePhWarning =
    params.esp32Online &&
    params.latestPh !== null &&
    params.latestPh < params.phMinAlarm
      ? `Sensor pH live terbaca asam (${params.latestPh.toFixed(2)} < ${params.phMinAlarm.toFixed(1)}): aplikasikan Kapur Dolomit 25–40 g/tanaman terlebih dahulu agar pupuk NPK terserap maksimal.`
      : null;

  const rawDate = params.plantingDate?.trim() || null;
  if (!rawDate || !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return {
      configured: false,
      plantingDate: null,
      cropName,
      hstDays: null,
      estimatedHarvestHst: harvestHst,
      progressPct: 0,
      daysToHarvest: null,
      phaseBadge: "Tanggal Tanam Belum Diatur",
      phaseDescription:
        "Pilih tanggal mulai pindah tanam/semai untuk mengaktifkan penghitung HST otomatis dan pengingat jadwal pupuk.",
      nextSchedule: null,
      livePhWarning,
      milestones: [],
    };
  }

  const [y, m, d] = rawDate.split("-").map(Number);
  const startLocal = new Date(y, m - 1, d, 0, 0, 0, 0);
  const now = new Date();
  const todayLocal = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );

  const diffDays = Math.floor(
    (todayLocal.getTime() - startLocal.getTime()) / 86400000
  );
  // Hari tanam dihitung sebagai 1 HST (atau 0 jika tanggal masa depan)
  const hstDays = Math.max(0, diffDays + 1);
  const progressPct = Math.min(100, Math.round((hstDays / harvestHst) * 100));
  const daysToHarvest = Math.max(0, harvestHst - hstDays);

  // Susun milestone pemupukan sesuai tipe komoditas
  const rawMilestones: Omit<FertilizerMilestone, "state">[] = isLeafy
    ? [
        {
          id: "m1",
          hstRangeLabel: "0 – 5 HST",
          triggerHst: 1,
          title: "Pupuk Dasar & Adaptasi Akar",
          dosage: "Kompos matang + Dolomit tipis + Asam Humat 2 ml/L",
          purpose: "Mempercepat pemulihan akar pasca pindah tanam",
        },
        {
          id: "m2",
          hstRangeLabel: "7 – 10 HST",
          triggerHst: 8,
          title: "Pupuk Susulan Vegetatif I",
          dosage: "Kocor NPK 16-16-16 (3 g/L air, 100 ml/tanaman)",
          purpose: "Memacu pertumbuhan daun muda hijau segar",
        },
        {
          id: "m3",
          hstRangeLabel: "16 – 20 HST",
          triggerHst: 17,
          title: "Pupuk Susulan Vegetatif II + Mikro",
          dosage: "Kocor NPK 16-16-16 (4 g/L) + Semprot Mg/Fe daun",
          purpose: "Menebalkan helaian daun & mencegah klorosis",
        },
        {
          id: "m4",
          hstRangeLabel: `25 – ${harvestHst} HST`,
          triggerHst: 26,
          title: "Pematangan Daun & Persiapan Panen",
          dosage: "Hentikan pupuk kimia pekat 5 hari sebelum panen",
          purpose: "Menjaga kerenyahan & kualitas panen bersih",
        },
      ]
    : [
        {
          id: "m1",
          hstRangeLabel: "1 – 7 HST",
          triggerHst: 3,
          title: "Pemulihan Pindah Tanam & Starter Akar",
          dosage: "Asam Humat + Trichoderma / Pupuk Hayati 200 ml/lubang",
          purpose: "Mencegah stres layu & melindungi perakaran awal",
        },
        {
          id: "m2",
          hstRangeLabel: "10 – 21 HST",
          triggerHst: 14,
          title: "Kocor Vegetatif I (Tunas & Percabangan)",
          dosage: "NPK 16-16-16 (3–4 g/L air, 200 ml/tanaman)",
          purpose: "Membentuk batang kokoh & tajuk daun rimbun",
        },
        {
          id: "m3",
          hstRangeLabel: "25 – 38 HST",
          triggerHst: 28,
          title: "Transisi Pembungaan (Booster Bunga)",
          dosage: "NPK 16-16-16 (5 g/L) + Semprot MKP (2 g/L) & Kalsium-Boron",
          purpose: "Merangsang pembungaan serempak & mencegah bunga rontok",
        },
        {
          id: "m4",
          hstRangeLabel: "42 – 60 HST",
          triggerHst: 45,
          title: "Pengisian & Pembesaran Buah",
          dosage: "NPK 16-16-16 + KNO3 Putih / Kalium (5 g/L, 250 ml/pohon)",
          purpose: "Memperbesar bobot buah & mencegah busuk ujung buah",
        },
        {
          id: "m5",
          hstRangeLabel: `65 – ${harvestHst}+ HST`,
          triggerHst: 68,
          title: isPerennial
            ? "Pemeliharaan Rutin Siklus Kebun"
            : "Fase Panen & Perawatan Kualitas Buah",
          dosage: "Semprot Kalsium + Kalium tiap 10 hari sesuai kondisi tanah",
          purpose: "Memperpanjang masa petik & daya simpan hasil panen",
        },
      ];

  let currentAssigned = false;
  const milestones: FertilizerMilestone[] = rawMilestones.map((m, idx) => {
    const nextTrigger =
      idx < rawMilestones.length - 1
        ? rawMilestones[idx + 1].triggerHst
        : harvestHst + 30;
    if (hstDays >= nextTrigger) {
      return { ...m, state: "completed" };
    }
    if (!currentAssigned && hstDays >= m.triggerHst - 2) {
      currentAssigned = true;
      return { ...m, state: "current" };
    }
    if (!currentAssigned && idx === 0) {
      currentAssigned = true;
      return { ...m, state: "current" };
    }
    return { ...m, state: "upcoming" };
  });

  // Tentukan label fase fisiologis
  let phaseBadge = "Fase Adaptasi Awal";
  let phaseDescription =
    "Fokus menjaga kelembapan tanah merata agar akar putih baru cepat menyebar.";
  const ratio = hstDays / harvestHst;
  if (ratio >= 0.85) {
    phaseBadge = isPerennial
      ? "Fase Pemeliharaan Aktif"
      : "Fase Pematangan & Siap Panen";
    phaseDescription =
      "Jaga drainase tidak tergenang dan cukupi unsur Kalium-Kalsium untuk kualitas panen terbaik.";
  } else if (ratio >= 0.52) {
    phaseBadge = "Fase Generatif (Pembesaran Buah)";
    phaseDescription =
      "Kebutuhan air dan Kalium tinggi; hindari fluktuasi tanah kering-basah ekstrem.";
  } else if (ratio >= 0.3) {
    phaseBadge = "Fase Transisi & Pembungaan";
    phaseDescription =
      "Tambahkan Fosfat (MKP) serta Kalsium-Boron agar bunga kuat dan tidak gugur.";
  } else if (hstDays > 7) {
    phaseBadge = "Fase Vegetatif Aktif (Daun & Batang)";
    phaseDescription =
      "Tanaman aktif membentuk daun dan cabang; pastikan pH netral agar NPK terserap optimal.";
  }

  // Jadwal terdekat (current atau upcoming pertama)
  const targetMilestone =
    milestones.find((m) => m.state === "upcoming") ||
    milestones.find((m) => m.state === "current") ||
    milestones[milestones.length - 1];

  let dueLabel = "Sesuai jadwal rutin";
  if (targetMilestone) {
    const delta = targetMilestone.triggerHst - hstDays;
    if (delta <= 0) {
      dueLabel = `Aktif Sekarang (${hstDays} HST)`;
    } else if (delta === 1) {
      dueLabel = `Besok (${targetMilestone.triggerHst} HST)`;
    } else {
      dueLabel = `${delta} hari lagi (${targetMilestone.triggerHst} HST)`;
    }
  }

  return {
    configured: true,
    plantingDate: rawDate,
    cropName,
    hstDays,
    estimatedHarvestHst: harvestHst,
    progressPct,
    daysToHarvest,
    phaseBadge,
    phaseDescription,
    nextSchedule: targetMilestone
      ? {
          title: targetMilestone.title,
          dueLabel,
          dosage: targetMilestone.dosage,
        }
      : null,
    livePhWarning,
    milestones,
  };
}
