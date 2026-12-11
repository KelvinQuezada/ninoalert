import { Box, Card, CardContent, Skeleton } from '@mui/material';

export function LoadingCards({ cantidad = 4, alto = 118 }: { cantidad?: number; alto?: number }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,1fr)', lg: `repeat(${cantidad},1fr)` }, gap: 2 }}>
      {Array.from({ length: cantidad }).map((_, i) => (
        <Card key={i}>
          <CardContent>
            <Skeleton width="45%" height={18} />
            <Skeleton width="65%" height={38} sx={{ mt: 1 }} />
            <Skeleton width="80%" height={14} />
          </CardContent>
        </Card>
      ))}
    </Box>
  );
}

export function LoadingBlock({ alto = 260 }: { alto?: number }) {
  return (
    <Box sx={{ width: '100%' }}>
      <Skeleton variant="rounded" height={alto} sx={{ borderRadius: 3 }} />
    </Box>
  );
}
