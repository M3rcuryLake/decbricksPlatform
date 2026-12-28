import { Avatar } from '@astryxdesign/core/Avatar'
import { Text } from '@astryxdesign/core/Text'
import { HStack, Stack } from '@astryxdesign/core/Stack'

type Message = {
  id: string
  userId: string
  username: string
  avatarUrl?: string
  content: string
  timestamp: string
  edited?: boolean
}

export default function Message({ message }: { message: Message }) {
  return (
    <Stack width="100%" gap={1} paddingBlock={1} paddingInline={3} className="min-w-0">
      <HStack gap={2} vAlign="start" width="100%" className="min-w-0 group">
        <Stack className="shrink-0">
          <Avatar
            src={message.avatarUrl ?? undefined}
            name={message.username}
            size="sm"
          />
        </Stack>
        <Stack gap={0.5} className="min-w-0 flex-1">
          <HStack gap={1} vAlign="center" wrap="wrap">
            <Text type="label" color="primary" weight="bold" maxLines={1}>
              {message.username}
            </Text>
            <Text type="supporting" color="secondary" size="sm">
              {message.timestamp}
            </Text>
            {message.edited && (
              <Text type="supporting" color="secondary" size="sm">
                (edited)
              </Text>
            )}
          </HStack>
          <Text type="body" color="primary" className="break-words whitespace-pre-wrap max-w-[60ch]">
            {message.content}
          </Text>
        </Stack>
      </HStack>
    </Stack>
  )
}
