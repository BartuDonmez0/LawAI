/** Pratik alan başına emsal karar arama konuları — genişletilebilir katalog */
export const KARAR_TOPICS = [
  {
    id: "istinaf",
    title: "İstinaf — hükmün bozulması/kaldırılması",
    birimAdi: "YERELHUKMAHKARARI",
    phrases: ["istinaf başvurusu hükmün kaldırılması"],
  },
  {
    id: "uzaklastirma",
    title: "6284 sayılı Kanun — uzaklaştırma/koruma kararı",
    birimAdi: "YERELHUKMAHKARARI",
    phrases: ["6284 sayılı kanun koruyucu tedbir kararı"],
  },
  {
    id: "icra-itiraz",
    title: "İcra takibine itiraz",
    birimAdi: "YERELHUKMAHKARARI",
    phrases: ["icra takibine itirazın iptali"],
  },
  {
    id: "tutuklama-itiraz",
    title: "Tutuklamaya itiraz",
    birimAdi: "YERELHUKMAHKARARI",
    phrases: ["tutuklamaya itiraz talebinin reddi"],
  },
  {
    id: "bosanma",
    title: "Boşanma — evlilik birliğinin sarsılması",
    birimAdi: "YARGITAYKARARI",
    phrases: ["evlilik birliğinin temelinden sarsılması boşanma"],
  },
  {
    id: "kira-tahliye",
    title: "Kira — tahliye davası",
    birimAdi: "YARGITAYKARARI",
    phrases: ["kiracının tahliyesi ihtiyaç nedeniyle"],
  },
  {
    id: "is-davasi",
    title: "İş davası — kıdem/ihbar tazminatı",
    birimAdi: "YARGITAYKARARI",
    phrases: ["kıdem tazminatı ihbar tazminatı işçi alacağı"],
  },
  {
    id: "tazminat",
    title: "Maddi/manevi tazminat",
    birimAdi: "YARGITAYKARARI",
    phrases: ["maddi manevi tazminat haksız fiil"],
  },
  {
    id: "ticari-alacak",
    title: "Ticari alacak davası",
    birimAdi: "YARGITAYKARARI",
    phrases: ["ticari alacak davası temerrüt faizi"],
  },
];

export function getKararTopic(id) {
  return KARAR_TOPICS.find((t) => t.id === id) || null;
}

export function listKararTopics() {
  return KARAR_TOPICS.map(({ id, title, birimAdi }) => ({ id, title, birimAdi }));
}
