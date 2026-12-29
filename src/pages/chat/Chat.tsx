import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import Message from '@/components/chat/Message.tsx'
import MessageInput from '@/components/chat/MessageInput.tsx'
import MemberList from '@/components/chat/MemberList.tsx'
import DiscordSidebar from '@/components/layout/DiscordSidebar.tsx'
import { useAuth } from '@/lib/authContext.ts'
import { MessageSquareIcon } from '@/components/icons/NavIcons.tsx'

type Channel = {
  id: string
  name: string
  topic?: string
}

const CHANNELS: Channel[] = [
  { id: 'general', name: 'general', topic: 'General discussion for all Decbricks contributors' },
  { id: 'announcements', name: 'announcements', topic: 'Important announcements from the team' },
  { id: 'project-alpha', name: 'project-alpha', topic: 'Client project discussion and coordination' },
  { id: 'help', name: 'help', topic: 'Get help from mentors and peers' },
]

const MOCK_MESSAGES = [
  {
    id: '1',
    userId: '1',
    username: 'alice_dev',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alice',
    content: 'Hey everyone! Just joined the Decbricks platform. Excited to start collaborating on projects.',
    timestamp: '10:30 AM',
    edited: false,
  },
  {
    id: '2',
    userId: '2',
    username: 'bob_design',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob',
    content: 'Welcome Alice! Great to have you on board. Check out #announcements for the latest updates.',
    timestamp: '10:32 AM',
    edited: true,
  },
  {
    id: '3',
    userId: '3',
    username: 'carol_pm',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Carol',
    content: 'Project Alpha kickoff meeting is today at 2 PM. See you all in the voice channel.',
    timestamp: '10:45 AM',
  },
  {
    id: '4',
    userId: '1',
    username: 'alice_dev',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alice',
    content: 'Thanks Carol! I\'ll be there.',
    timestamp: '10:46 AM',
  },
  {
    id: '5',
    userId: '4',
    username: 'dave_lead',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Dave',
    content: 'Does anyone have experience with React Router 7? I could use a quick review on my implementation.',
    timestamp: '11:00 AM',
  },
  {
    id: '6',
    userId: '2',
    username: 'bob_design',
    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob',
    content: "I've used it! What specifically are you working on?",
    timestamp: '11:02 AM',
  },
]

const MOCK_MEMBERS = [
  { id: '1', username: 'alice_dev', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alice', status: 'online' as const },
  { id: '2', username: 'bob_design', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob', status: 'online' as const },
  { id: '3', username: 'carol_pm', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Carol', status: 'online' as const },
  { id: '4', username: 'dave_lead', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Dave', status: 'idle' as const },
  { id: '5', username: 'eve_student', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Eve', status: 'dnd' as const },
  { id: '6', username: 'frank_mentor', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Frank', status: 'offline' as const },
]

export default function Chat() {
  const { profile } = useAuth()
  const [messages, setMessages] = useState(MOCK_MESSAGES)

  const channel = CHANNELS.find((c) => c.id === 'general') || CHANNELS[0]

  const handleSend = (content: string) => {
    const newMsg = {
      id: Date.now().toString(),
      userId: profile?.id ?? 'me',
      username: profile?.full_name ?? profile?.handle ?? 'Contributor',
      avatarUrl: profile?.avatar_url ?? undefined,
      content,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      edited: false,
    } as typeof MOCK_MESSAGES[number]
    setMessages((prev) => [...prev, newMsg])
  }

  return (
    <Stack width="100%" className="h-full bg-[#1a1a1d] flex flex-col overflow-hidden">
      <HStack
        as="header"
        width="100%"
        height={52}
        hAlign="between"
        vAlign="center"
        className="border-b border-[#2f3136] bg-[#18191c] px-4 z-10 flex-shrink-0"
      >
        <HStack gap={3} vAlign="center" width="100%" className="min-w-0">
          <Stack className="relative shrink-0">
            <div className="w-8 h-8 rounded-full bg-[#5865F2] flex items-center justify-center text-white font-bold text-sm">
              #{channel.name.charAt(0).toUpperCase()}
            </div>
          </Stack>
          <VStack gap={0} className="min-w-0 flex-1">
            <Text type="label" color="primary" weight="semibold" maxLines={1}>
              #{channel.name}
            </Text>
            {channel.topic && (
              <Text type="supporting" color="secondary" size="sm" maxLines={1}>
                {channel.topic}
              </Text>
            )}
          </VStack>
        </HStack>

        <HStack gap={2} vAlign="center" width="100%" className="px-4">
          <Button
            label="📌"
            variant="ghost"
            size="sm"
            isIconOnly
            className="w-8 h-8 rounded-full text-[#8e9297] hover:text-[#fff] hover:bg-[#2f3136]"
          />
          <Button
            label="🔍"
            variant="ghost"
            size="sm"
            isIconOnly
            className="w-8 h-8 rounded-full text-[#8e9297] hover:text-[#fff] hover:bg-[#2f3136]"
          />
          <Button
            label="Members"
            variant="ghost"
            size="sm"
            className="px-3 text-[#8e9297] hover:text-[#fff] hover:bg-[#2f3136]"
          />
          <Button
            label="Voice"
            variant="ghost"
            size="sm"
            icon={<MessageSquareIcon />}
            isIconOnly
            className="w-8 h-8 rounded-full text-[#8e9297] hover:text-[#fff] hover:bg-[#2f3136]"
          />
        </HStack>
      </HStack>

      <HStack width="100%" className="min-h-0 flex-1 overflow-y-auto">
        <DiscordSidebar />
        <Stack width="100%" padding={3} gap={2} className="min-h-0 flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <HStack hAlign="center" vAlign="center" width="100%" padding={8}>
              <Text color="secondary">No messages yet. Start the conversation!</Text>
            </HStack>
          ) : (
            messages.map((msg) => (
              <Message key={msg.id} message={msg} />
            ))
          )}
          <MessageInput onSend={handleSend} />
        </Stack>
        <MemberList members={MOCK_MEMBERS} />
      </HStack>
    </Stack>
  )
}
