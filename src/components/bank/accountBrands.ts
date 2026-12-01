type AccountBrand = { id: string; label: string; aliases: string[]; types: string[] };

const bankTypes = ["bank", "credit_card"];
export const ACCOUNT_BRANDS: AccountBrand[] = [
  { id: "blu-bca", label: "blu by BCA", aliases: ["blu", "bca digital"], types: bankTypes },
  { id: "bca", label: "BCA", aliases: ["bca", "bank central asia"], types: bankTypes },
  { id: "mandiri", label: "Mandiri", aliases: ["mandiri"], types: bankTypes },
  { id: "bri", label: "BRI", aliases: ["bri", "bank rakyat indonesia"], types: bankTypes },
  { id: "bni", label: "BNI", aliases: ["bni", "bank negara indonesia"], types: bankTypes },
  { id: "btn", label: "BTN", aliases: ["btn", "bank tabungan negara"], types: bankTypes },
  { id: "bsi", label: "BSI", aliases: ["bsi", "bank syariah indonesia"], types: bankTypes },
  { id: "cimb-niaga", label: "CIMB Niaga", aliases: ["cimb", "cimb niaga"], types: bankTypes },
  { id: "danamon", label: "Danamon", aliases: ["danamon"], types: bankTypes },
  { id: "permata", label: "Permata", aliases: ["permata", "permatabank"], types: bankTypes },
  { id: "ocbc-nisp", label: "OCBC", aliases: ["ocbc", "ocbc nisp"], types: bankTypes },
  { id: "mega", label: "Bank Mega", aliases: ["mega"], types: bankTypes },
  { id: "jago", label: "Bank Jago", aliases: ["jago"], types: bankTypes },
  { id: "jenius", label: "Jenius", aliases: ["jenius"], types: bankTypes },
  { id: "seabank", label: "SeaBank", aliases: ["seabank", "sea bank"], types: bankTypes },
  { id: "gopay", label: "GoPay", aliases: ["gopay", "go pay"], types: ["ewallet"] },
  { id: "ovo", label: "OVO", aliases: ["ovo"], types: ["ewallet"] },
  { id: "dana", label: "DANA", aliases: ["dana"], types: ["ewallet"] },
  { id: "shopee-pay", label: "ShopeePay", aliases: ["shopeepay", "shopee pay"], types: ["ewallet"] },
  { id: "linkaja", label: "LinkAja", aliases: ["linkaja", "link aja"], types: ["ewallet"] },
  { id: "bca-flazz", label: "Flazz BCA", aliases: ["flazz"], types: ["emoney"] },
  { id: "bri-brizzi", label: "Brizzi BRI", aliases: ["brizzi"], types: ["emoney"] },
  { id: "bni-tapcash", label: "TapCash BNI", aliases: ["tapcash", "tap cash"], types: ["emoney"] },
  { id: "mandiri-e-money", label: "E-Money Mandiri", aliases: ["mandiri", "e money"], types: ["emoney"] },
  { id: "kredivo", label: "Kredivo", aliases: ["kredivo"], types: ["paylater"] },
  { id: "akulaku", label: "Akulaku", aliases: ["akulaku"], types: ["paylater"] },
  { id: "indodana", label: "Indodana", aliases: ["indodana"], types: ["paylater"] },
];

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function findAccountBrand(name: string, type = "bank") {
  const normalized = ` ${normalize(name)} `;
  return ACCOUNT_BRANDS.find(brand => brand.types.includes(type || "bank") && brand.aliases.some(alias => normalized.includes(` ${normalize(alias)} `)));
}
