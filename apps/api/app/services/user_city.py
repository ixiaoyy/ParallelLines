"""主站用户私有城市，只处理当前偏好，不生成历史记录或对外身份声明。"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AuthenticationError, ConflictError
from app.db.base import as_utc_datetime, utcnow
from app.models.user import User
from app.schemas.users import SavedCity, UserCitySnapshot, UserCityUpdate

PRIVATE_CITY_FIELDS = tuple(SavedCity.model_fields)


def _snapshot(user: User) -> UserCitySnapshot:
    """从本次显式加载的私有列返回本人快照；未开启和清除都不返回地点。"""
    city = SavedCity.model_validate(user, from_attributes=True) if user.city_id else None
    return UserCitySnapshot(user_id=user.id, city=city)


class UserCityService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get(self, user: User) -> UserCitySnapshot:
        """按已认证的当前用户读取城市，供本人页面和个人数据导出共用。"""
        await self.session.refresh(user, attribute_names=PRIVATE_CITY_FIELDS)
        return _snapshot(user)

    async def save(self, user: User, payload: UserCityUpdate) -> UserCitySnapshot:
        """锁定本人的最新偏好并比较微秒版本，防止旧页面覆盖手选或重新开启已关闭的同步。"""
        await self.session.refresh(
            user, attribute_names=(*PRIVATE_CITY_FIELDS, "status"), with_for_update=True
        )
        if user.status != "active":
            raise AuthenticationError()
        current = user.location_updated_at
        if (as_utc_datetime(current) if current else None) != payload.expected_updated_at:
            raise ConflictError("city_changed", "其他设备已修改城市，请重新读取后再选择。")

        city = payload.city
        if city is None:
            user.clear_private_city()
        else:
            user.city_id = city.city_id
            user.city_name = city.city_name
            user.province = city.province
            user.country = city.country
            user.location_source = city.location_source
            user.location_updated_at = utcnow()
        snapshot = _snapshot(user)
        await self.session.commit()
        return snapshot
