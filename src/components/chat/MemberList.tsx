import { Avatar } from '@astryxdesign/core/Avatar'
import { Text } from '@astryxdesign/core/Text'
import { HStack, Stack } from '@astryxdesign/core/Stack'

type Member = {
  id: string
  username: string
  avatarUrl?: string
  status: 'online' | 'idle' | 'dnd' | 'offline'
  role?: 'owner' | 'admin' | 'member'
}

const STATUS_COLORS: Record<string, string> = {
  online: '#43b581',
  idle: '#faa82c',
  dnd: '#f04747',
  offline: '#808386',
}

export default function MemberList({ members }: { members: Member[] }) {
  const onlineMembers = members.filter((m) => m.status === 'online')
  const otherMembers = members.filter((m) => m.status !== 'online')

  return (
    <Stack width="100%" className="h-full bg-[#18191c] border-l border-[#2f3136] flex flex-col">
      <Stack padding={3} gap={2} width="100%" className="border-b border-[#2f3136] flex-shrink-0">
        <HStack gap={1} hAlign="between" vAlign="center" width="100%">
          <Text type="label" color="primary" weight="bold" size="sm">
            Members
          </Text>
          <Text type="supporting" color="secondary" size="sm">
            {members.length} online
          </Text>
        </HStack>
      </Stack>

      <Stack width="100%" padding={2} gap={1} className="min-h-0 flex-1 overflow-y-auto">
        {onlineMembers.length > 0 ? (
          <>
            <Text type="supporting" color="secondary" size="sm" className="px-2 uppercase tracking-wider">
              ONLINE
            </Text>
            {onlineMembers.map((member) => (
              <HStack
                key={member.id}
                gap={2}
                vAlign="center"
                padding={1}
                width="100%"
                className="rounded-lg cursor-pointer hover:bg-[#2f3136]"
              >
                <Stack className="relative shrink-0">
                  <Avatar
                    src={member.avatarUrl ?? undefined}
                    name={member.username}
                    size="sm"
                  />
                  <span className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-[#18191c] ${STATUS_COLORS[member.status]}`} />
                </Stack>
                <Text type="label" color="primary" weight="medium" maxLines={1} className="min-w-0">
                  {member.username}
                </Text>
              </HStack>
            ))}
          </>
        ) : (
          <>
            <Text type="supporting" color="secondary" size="sm" className="px-2 uppercase tracking-wider">
              NO ONE ONLINE
            </Text>
          </>
        )}

        {otherMembers.length > 0 && (
          <>
            <Text type="supporting" color="secondary" size="sm" className="px-2 uppercase tracking-wider mt-3">
              OFFLINE
            </Text>
            {otherMembers.map((member) => (
              <HStack
                key={member.id}
                gap={2}
                vAlign="center"
                padding={1}
                width="100%"
                className="cursor-pointer hover:bg-[#2f3136] rounded-lg"
              >
                <Stack className="relative shrink-0">
                  <Avatar
                    src={member.avatarUrl ?? undefined}
                    name={member.username}
                    size="sm"
                  />
                  <span className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-[#18191c] ${STATUS_COLORS[member.status]}`} />
                </Stack>
                <Text type="label" color="secondary" size="sm" weight="medium" maxLines={1} className="min-w-0">
                  {member.username}
                </Text>
              </HStack>
            ))}
          </>
        )}
      </Stack>
    </Stack>
  )
}
