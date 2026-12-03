import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
  Tailwind,
} from "@react-email/components";
import * as React from "react";

interface SecretSantaEmailProps {
  revealUrl?: string;
}

export const SecretSantaEmail = ({
  revealUrl = "https://urwallet.vercel.app/wallet?tab=santa",
}: SecretSantaEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Secret Santa matches are ready! Click to reveal who you got 🎁</Preview>
      <Tailwind>
        <Body className="bg-[#FCF8F2] font-sans my-auto mx-auto pt-[40px] pb-[40px]">
          {/* Main Card */}
          <Container className="bg-white border-2 border-[#c84b31] rounded-2xl mx-auto p-10 max-w-[500px] shadow-sm">
            {/* Festive Pill */}
            <Section className="text-center mb-4">
              <Text className="inline-block bg-[#FEF2F2] border border-[#c84b31]/40 text-[#b83227] text-xs font-black uppercase tracking-[0.2em] px-4 py-1.5 rounded-full m-0">
                🎄 Upper Room Secret Santa
              </Text>
            </Section>

            <Heading className="text-[#324b4c] text-3xl font-black text-center mt-2 mb-3 p-0 tracking-tight">
              Your Match Is Ready! 🎁
            </Heading>

            <Text className="text-[#324b4c]/85 text-base leading-6 text-center mt-2 mb-6">
              The Secret Santa draw is officially complete! Your name has been paired with someone special in our Upper Room family.
            </Text>

            {/* Secret Reminder Box */}
            <Section className="bg-[#F4F7F5] border border-[#324b4c]/20 rounded-xl p-4 text-center mb-8">
              <Text className="text-[#324b4c] text-xs font-black uppercase tracking-[0.15em] m-0 mb-1">
                🤫 Keep It A Secret
              </Text>
              <Text className="text-[#324b4c]/80 text-sm font-medium m-0 leading-5">
                Sign in to your UR Wallet and open the Secret Santa tab to uncover who you are gifting!
              </Text>
            </Section>

            {/* Big Reveal CTA Button */}
            <Section className="text-center mt-2 mb-6">
              <Button
                className="bg-[#b83227] rounded-2xl text-white text-lg font-black no-underline text-center px-10 py-4 tracking-wide"
                href={revealUrl}
              >
                Reveal Your Secret Santa →
              </Button>
            </Section>

            <Text className="text-[#324b4c]/60 text-xs text-center m-0">
              Shh! Make sure nobody is peeking at your screen before you click reveal.
            </Text>

            <Hr className="border-[#E8DFD5] my-6" />

            <Text className="text-[#8898aa] text-xs leading-5 text-center m-0">
              Please do NOT reply to this email. This is an auto generated message from The Upper Room.
            </Text>
          </Container>

          {/* Footer Bar */}
          <Container className="mx-auto w-[500px] bg-[#324b4c] rounded-b-xl p-8 text-center mt-0 shadow-md border-t-4 border-[#c84b31]">
            <Text className="text-[#FCF8F2] text-xl font-black m-0 tracking-[0.15em] uppercase">
              The Upper Room
            </Text>
            <Text className="text-[#d88452] text-[10px] font-bold uppercase tracking-[0.3em] mt-2 mb-0">
              Secret Santa Exchange
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

export default SecretSantaEmail;
