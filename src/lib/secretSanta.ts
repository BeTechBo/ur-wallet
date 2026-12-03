import { randomInt } from 'crypto';

export const DEFAULT_SECRET_SANTA_USERS: { id: string; label: string }[] = [
  { id: 'ba9df9a2-28e5-4fb6-ad32-9acfcec6b165', label: 'Ebram Raafat' },
  { id: '80c7673d-be4a-4b07-a9f1-2e9cfb022a79', label: 'Elaria Ashraf' },
  { id: 'b0a72b56-5d76-468d-9663-15084538b124', label: 'Manuel Mina Mahfouz' },
  { id: 'c4c135c8-0c2f-450b-a236-16fc0871f003', label: 'Tony Milad' },
  { id: 'cfe6ede9-7337-436d-b3fc-289a78255395', label: 'Shantel Mansy' },
  { id: '8c56d3af-0e45-405c-8b57-0f23e1dcd814', label: 'Mora Magdy' },
  { id: '877a85f0-9eb4-4658-8f96-96e7c32ae2a6', label: 'Youssef Nader' },
  { id: '2c95a42c-c6b4-47f7-ab9a-c14262b4a453', label: 'Marvina Gress' },
  { id: 'd4a7be63-5344-47ea-8186-ece1069aee58', label: 'Kero Remon' },
  { id: '82f51374-856d-42bc-88e9-7e58f4257357', label: 'Karen Abdelshahid' },
  { id: '05d2c511-3d77-4d01-83ed-6597cddaa2e2', label: 'Ledia Emad' },
  { id: '0ce03d2d-773e-4210-ab41-0bd525d8abf9', label: 'Magdoleen Matthias' },
  { id: '1cd9a142-af9a-4783-a28c-0ec17a73805d', label: 'Christie Azer' },
  { id: '31da27af-8d2e-4b80-9721-c428ec10549a', label: 'Mariam Atta' },
  { id: '11f79a7e-3fd8-47ca-b01e-e6a397825482', label: 'Sophia Essam Halim' },
  { id: '3def0d76-ede2-4c7c-a3ee-ca385733dd3c', label: 'Mariam Usama' },
  { id: 'a9f813be-4f5b-4d93-b5d4-2c931da6ac7c', label: 'Jessica Gerges' },
  { id: '3950bd67-9879-468d-9f1b-48032cc73594', label: 'Ebram Youssef' },
  { id: 'beab3147-35b4-496c-b74e-d666047c891b', label: 'Yohanna Emad' },
  { id: 'db679ac2-6c5c-4412-bf73-32ab9275a530', label: 'Mark Wasim Attia' },
  { id: '6cce54ce-5e1f-48ae-827d-19ffbed1ea70', label: 'Jerome Maged' },
  { id: '85c442f6-cb51-4b50-a2e2-6246f7a32c5c', label: 'Rachel Takla' },
  { id: '2eae7031-2407-43b4-8534-567f821f2fdd', label: 'Mariam Ayman' },
  { id: '06daefef-e160-4213-877d-009d6032130f', label: 'Bavly Peter' },
  { id: '8f3339d5-d74d-48fd-9d34-230781d4d34f', label: 'Carl Nader' },
  { id: 'b8c40d92-945d-4770-bd7b-819cdf65403b', label: 'Kareem Baher' },
  { id: '4b93eaf4-175d-4d1a-b01a-2d42da20421a', label: 'Marcelino Samer' },
  { id: 'bde738ff-2118-42c7-97ba-375d868ea32d', label: 'Martin Wael' },
  { id: 'af67e5c3-1683-4104-9fea-dfcb2da638e0', label: 'Pavli Remon' },
];

export const DEFAULT_SECRET_SANTA_GUESTS: string[] = ['Mariam Mofeed'];

export interface SecretSantaNode {
  participantId: string;
  userId: string | null;
}

export interface SecretSantaPair {
  giver_participant_id: string;
  receiver_participant_id: string;
  giver_user_id: string | null;
}

/**
 * Generates a single cryptographic random cycle across all participants (registered + offline guests).
 * Because N >= 3 and every participant forms one closed ring (p[0] -> p[1] -> ... -> p[n-1] -> p[0]):
 * - Nobody gets themselves (X -> X is impossible)
 * - No mutual pairs exist (X -> Y never implies Y -> X)
 * - Every participant gives to exactly 1 person and receives from exactly 1 person
 */
export function generateSecretSantaPairs(nodes: SecretSantaNode[]): SecretSantaPair[] {
  const uniqueMap = new Map<string, SecretSantaNode>();
  for (const n of nodes) {
    if (n.participantId) uniqueMap.set(n.participantId, n);
  }
  const uniqueNodes = Array.from(uniqueMap.values());

  if (uniqueNodes.length < 3) {
    throw new Error('At least 3 participants are required so that X -> Y never implies Y -> X.');
  }

  const shuffled = [...uniqueNodes];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const pairs: SecretSantaPair[] = shuffled.map((giver, idx) => ({
    giver_participant_id: giver.participantId,
    receiver_participant_id: shuffled[(idx + 1) % shuffled.length].participantId,
    giver_user_id: giver.userId,
  }));

  // Defensive verification of all Secret Santa invariants
  const pairMap = new Map<string, string>();
  const receivers = new Set<string>();
  for (const { giver_participant_id, receiver_participant_id } of pairs) {
    if (giver_participant_id === receiver_participant_id) {
      throw new Error('Invalid Secret Santa match: self assignment detected.');
    }
    pairMap.set(giver_participant_id, receiver_participant_id);
    receivers.add(receiver_participant_id);
  }
  if (pairMap.size !== uniqueNodes.length || receivers.size !== uniqueNodes.length) {
    throw new Error('Invalid Secret Santa match: bijection check failed.');
  }
  for (const [giver, receiver] of pairMap.entries()) {
    if (pairMap.get(receiver) === giver) {
      throw new Error('Invalid Secret Santa match: mutual 2-cycle detected.');
    }
  }

  return pairs;
}
