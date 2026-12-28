import { useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { ChevronsUpDownIcon, LogOutIcon, MessageSquareIcon, SlidersIcon } from '@/components/icons/NavIcons.tsx'
import { useAuth } from '@/lib/authContext.ts'

type Channel = {
  id: string
  name: string
  type: 'text' | 'voice'
  unread?: number
}

const CHANNELS: Channel[] = [
  { id: 'general', name: 'general', type: 'text', unread: 3 },
  { id: 'announcements', name: 'announcements', type: 'text' },
  { id: 'project-alpha', name: 'project-alpha', type: 'text', unread: 1 },
  { id: 'help', name: 'help', type: 'text' },
]

const VOICE_CHANNELS = ['voice-general', 'voice-study']

export default function DiscordSidebar() {
  const { profile, signOut } = useAuth()
  const [collapsed] = useState(false)
  const [selectedChannel, setSelectedChannel] = useState('general')

  const serverHeader = collapsed ? (
    <HStack hAlign="center" paddingBlock={2}>
      <Button
        label="D"
        variant="ghost"
        size="sm"
        className="rounded-full bg-[#5865F2] text-white w-10 h-10 flex-shrink-0"
        onClick={() => setSelectedChannel('general')}
      />
    </HStack>
  ) : (
    <Stack paddingInline={2} paddingBlock={2} width="100%">
      <HStack gap={3} vAlign="center" hAlign="between" padding={3} width="100%" className="group cursor-pointer rounded-lg hover:bg-[#2f3136]">
        <Stack className="relative shrink-0">
          <div className="w-10 h-10 rounded-full bg-[#5865F2] flex items-center justify-center text-white font-bold text-lg">
            D
          </div>
          <span className="absolute -bottom-1 -right-1 w-2 h-2 rounded-full border-2 border-[#1a1a1d] bg-[#43b581]" />
        </Stack>
        <VStack gap={0} className="min-w-0 flex-1">
          <Text type="label" color="primary" weight="bold" maxLines={1}>
            Decbricks
          </Text>
          <Text type="supporting" color="secondary" maxLines={1}>
            Contributor Platform
          </Text>
        </VStack>
        <Text color="secondary"><ChevronsUpDownIcon /></Text>
      </HStack>
    </Stack>
  )

  const channelList = collapsed ? (
    <VStack gap={1} paddingBlock={2}>
      {CHANNELS.map((channel) => (
        <Button
          key={channel.id}
          label={channel.name.charAt(0).toUpperCase()}
          variant="ghost"
          size="sm"
          className="w-10 h-10 rounded-full flex-shrink-0 text-[10px]"
          onClick={() => setSelectedChannel(channel.id)}
          aria-label={`#${channel.name}`}
        />
      ))}
    </VStack>
  ) : (
    <VStack gap={1} paddingBlock={2} paddingInline={1}>
      {CHANNELS.map((channel) => (
        <Button
          key={channel.id}
          label={`#${channel.name}`}
          variant="ghost"
          size="sm"
          className="w-full rounded-lg text-left hover:bg-[#2f3136]"
          onClick={() => setSelectedChannel(channel.id)}
        >
          <HStack gap={2} vAlign="center" width="100%">
            <MessageSquareIcon />
            <Text type="label" color={selectedChannel === channel.id ? 'primary' : 'secondary'} weight="medium" maxLines={1}>
              #{channel.name}
            </Text>
            {channel.unread && (
              <Badge variant="info" label={channel.unread} />
            )}
          </HStack>
        </Button>
      ))}
    </VStack>
  )

  const voiceList = collapsed ? null : (
    <VStack gap={1} paddingBlock={2} paddingInline={1}>
      <Text type="supporting" color="secondary" className="px-2 text-[10px] uppercase tracking-wider">
        Voice Channels
      </Text>
      <VStack gap={1}>
        {VOICE_CHANNELS.map((voiceId) => (
          <Button
            key={voiceId}
            label={voiceId.replace('voice-', '')}
            variant="ghost"
            size="sm"
            className="w-full rounded-lg text-left hover:bg-[#2f3136]"
          >
            <HStack gap={2} vAlign="center" width="100%">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-[#43b581]">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M19 5l-4 4-4-4" />
              </svg>
              <Text type="label" color="secondary" weight="medium" maxLines={1}>
                {voiceId.replace('voice-', '')}
              </Text>
            </HStack>
          </Button>
        ))}
      </VStack>
    </VStack>
  )

  return (
    <aside
      className={`flex flex-col h-dvh bg-[#1a1a1d] border-r border-[#2f3136] transition-all duration-300 ${
        collapsed ? 'w-16' : 'w-80'
      }`}
      aria-label="Main navigation"
    >
      <div className="flex-shrink-0">{serverHeader}</div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        <VStack gap={2} paddingInline={1} paddingBlock={2}>
          <Text type="supporting" color="secondary" className="px-2 text-[10px] uppercase tracking-wider">
            Text Channels
          </Text>
          {channelList}
        </VStack>

        <VStack gap={2} paddingBlock={2} paddingInline={1}>
          {voiceList}
        </VStack>
      </nav>

      <div className="flex-shrink-0 border-t border-[#2f3136]">
        {collapsed ? (
          <VStack gap={2} hAlign="center" paddingBlock={2}>
            <Avatar
              src={profile?.avatar_url ?? undefined}
              name={profile?.full_name ?? profile?.handle ?? 'User'}
              size="sm"
            />
            <Button
              label="Sign out"
              variant="ghost"
              size="sm"
              icon={<LogOutIcon />}
              isIconOnly
              onClick={() => void signOut()}
            />
          </VStack>
        ) : (
          <Stack paddingInline={2} paddingBlock={2} width="100%">
            <HStack gap={2} vAlign="center" hAlign="between" padding={2} width="100%" className="discord-user-dock">
              <Link to="/me" className="min-w-0 flex-1">
                <HStack gap={2} vAlign="center">
                  <Stack className="relative shrink-0">
                    <Avatar
                      src={profile?.avatar_url ?? undefined}
                      name={profile?.full_name ?? profile?.handle ?? 'Contributor'}
                      size="sm"
                    />
                  </Stack>
                  <VStack gap={0} className="min-w-0 flex-1">
                    <HStack gap={1.5} vAlign="center">
                      <Text type="label" color="primary" maxLines={1}>
                        {profile?.full_name ?? profile?.handle ?? 'Contributor'}
                      </Text>
                      <Stack className="relative shrink-0">
                        <span className="w-2 h-2 rounded-full bg-[#43b581] border-2 border-[#1a1a1d]" />
                      </Stack>
                    </HStack>
                    <Text type="supporting" color="secondary" maxLines={1}>
                      @{profile?.handle ?? 'member'}
                    </Text>
                  </VStack>
                </HStack>
              </Link>
              <HStack gap={0.5} vAlign="center">
                <Button label="Settings" variant="ghost" size="sm" href="/settings" icon={<SlidersIcon />} isIconOnly />
                <Button label="Sign out" variant="ghost" size="sm" icon={<LogOutIcon />} isIconOnly onClick={() => void signOut()} />
              </HStack>
            </HStack>
          </Stack>
        )}
      </div>
    </aside>
  )
}
