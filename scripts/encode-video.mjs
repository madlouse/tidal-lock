// Browser captures are full-range sRGB. JPEG carries a BT.601 matrix,
// PNG is RGB. Encode just once for the final reel and tag the video
// explicitly so a player doesn't have to infer the matrix from its size.
export function broadcast(format){
  return 'scale=in_range=pc:out_range=tv:'+(format==='jpg'?'in_color_matrix=bt601:':'')+
    'out_color_matrix=bt709:flags=accurate_rnd+bicubic,format=yuv420p,'+
    'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709'
}
